import assert from "node:assert/strict";
import diagnosticsChannel from "node:diagnostics_channel";
import { spawn, type ChildProcess } from "node:child_process";
import { chromium } from "playwright";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "t24-observation-"));
let child: ChildProcess | undefined;
let sentinel: net.Server | undefined;
let gateway: Awaited<typeof import("./persistent-room-detached-turn-setup.js")>["gateway"] | undefined;
let interval: NodeJS.Timeout | undefined;
let serverPort: number | undefined;
let gatewayPort: number | undefined;
let sentinelPort: number | undefined;
const supervisorChildren: Array<{ process: ChildProcess; closed: Promise<void>; watchdog: boolean }> = [];
let supervisorTrackingFailed = false;
const trackSupervisorChild = (message: unknown) => {
 try {
  const child = (message as { process: ChildProcess }).process;
  const entry = { process: child, closed: Promise.resolve(), watchdog: false };
  entry.closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  supervisorChildren.push(entry);
  child.once("spawn", () => { entry.watchdog = child.spawnargs.includes("exxperts-smoke-watchdog"); });
  child.once("error", () => { supervisorTrackingFailed = true; });
 } catch { supervisorTrackingFailed = true; }
};
diagnosticsChannel.subscribe("child_process", trackSupervisorChild);
const browserGroups = new Map<number, boolean>();
const ownedProcesses = new Map<number, { closed: boolean; watchdog: boolean }>();
const childScript = fileURLToPath(new URL("./suggestions-observation-child.ts", import.meta.url));
const tsx = import.meta.resolve("tsx/esm");
const browserExecutable = chromium.executablePath();
const listen = async (port = 0) => {
 const server = net.createServer();
 await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
 return server;
};
const close = async (server: net.Server) => await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
async function rebind(port: number) { const probe = await listen(port); await close(probe); }
async function run(home: string, port: number, failure: boolean, fixture?: Awaited<typeof import("./persistent-room-detached-turn-setup.js")>) {
 fs.mkdirSync(home, { recursive: true });
 const runner = spawn(process.execPath, ["--import", tsx, childScript], {
  detached: true, stdio: ["ignore", "pipe", "pipe", "ipc"],
  env: { ...process.env, DOTENV_CONFIG_PATH: path.join(home, ".env"), TMPDIR: home, TMP: home, TEMP: home, XDG_CONFIG_HOME: path.join(home, "config"), XDG_CACHE_HOME: path.join(home, "cache"), XDG_DATA_HOME: path.join(home, "data"), XDG_STATE_HOME: path.join(home, "state"), T24_BROWSER_EXECUTABLE: browserExecutable, T24_OBSERVATION_CHILD: "1", T24_OBSERVATION_FAILURE: failure ? "1" : "0", T24_OBSERVATION_HOME: home, T24_OBSERVATION_PORT: String(port), EXXPERTS_SCHEDULER_PREFLIGHT_LOOP_INTERVAL_MS: "1000", EXXPERTS_SCHEDULER_EXECUTION_LOOP_INTERVAL_MS: "1000" },
 });
 child = runner;
 let output = "";
 let ready = false;
 let cleaned = false;
 runner.stdout!.on("data", (data) => { output += String(data); });
 runner.stderr!.on("data", (data) => { output += String(data); });
 const sendGateway = () => {
  if (fixture && runner.connected) runner.send({ kind: "gateway", requests: fixture.gatewayRequests.map(({ model, roles, suggestion, syntheticBackground, startedAt, slow, hang, aborted, finished, sent }) => ({ model, roles, suggestion, syntheticBackground, startedAt, slow, hang, aborted, finished, sent })) });
 };
 runner.on("message", (message: any) => {
  if (message?.kind === "ready") ready = true;
  if (message?.kind === "cleanup") cleaned = true;
  if (message?.kind === "ownedStarted") ownedProcesses.set(message.pid, { closed: false, watchdog: message.watchdog });
  if (message?.kind === "ownedClosed") { const owned = ownedProcesses.get(message.pid); if (owned) owned.closed = true; }
  if (message?.kind === "browserStarted") browserGroups.set(message.pid, false);
  if (message?.kind === "browserClosed") { assert.ok(browserGroups.has(message.pid)); browserGroups.set(message.pid, true); }
  if (message?.kind === "gatewaySync") { sendGateway(); if (runner.connected) runner.send({ kind: "gatewaySynced" }); }
  if (message?.kind === "suggestionResponse") fixture?.setSuggestionResponse(message.value);
  if (message?.kind === "release") fixture?.gatewayRequests[message.index]?.release(message.count);
  if (message?.kind === "fail") fixture?.gatewayRequests[message.index]?.fail();
 });
 if (fixture) interval = setInterval(sendGateway, 50);
 const result = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
  const timer = setTimeout(() => reject(Error("isolated runner timed out")), failure ? 30000 : 180000);
  runner.once("error", (error) => { clearTimeout(timer); reject(error); });
  runner.once("close", (code, signal) => { clearTimeout(timer); resolve({ code, signal }); });
 });
 if (interval) { clearInterval(interval); interval = undefined; }
 assert.equal(result.signal, null, "runner was not killed");
 if (failure) {
  assert.equal(result.code, 1);
  assert.ok(!ready && !cleaned, "abrupt bind failure precedes readiness and child cleanup");
  assert.equal(browserGroups.size, 0, "no browser was launched before readiness");
  assert.equal(ownedProcesses.size, 0, "no supervised descendants started before the bind failure");
  assert.match(output, /already in use/);
  console.log("EADDRINUSE: expected exit 1, no readiness, child reaped");
 } else {
  if (result.code !== 0) process.stderr.write(output);
  assert.equal(result.code, 0);
  const timing = output.match(/fake completion to visible hint: [0-9.]+ ms/);
  assert.ok(timing, "instrumented delivery timing is reported");
  console.log(timing[0]);
  assert.ok(ready && cleaned, "child reached readiness and completed cleanup");
  assert.ok(browserGroups.size > 0 && [...browserGroups.values()].every(Boolean), "browser processes were reaped by the child");
  assert.ok([...ownedProcesses.values()].some((entry) => entry.watchdog), "the fixture watchdog was observed");
  assert.ok([...ownedProcesses.values()].every((entry) => entry.closed), "all observed direct descendants were reaped by the child");
  for (const pid of browserGroups.keys()) {
   try { process.kill(-pid, 0); assert.fail("browser process group survived"); } catch (error: any) { if (error.code !== "ESRCH") throw error; }
  }
 }
 try { process.kill(-runner.pid!, 0); assert.fail("owned process group survived"); } catch (error: any) { if (error.code !== "ESRCH") throw error; }
 child = undefined;
}
try {
 sentinel = await listen();
 const failurePort = (sentinel.address() as AddressInfo).port;
 sentinelPort = failurePort;
 await run(path.join(root, "failure"), failurePort, true);
 await close(sentinel); sentinel = undefined;
 await rebind(failurePort); sentinelPort = undefined;
 process.env.T24_OBSERVATION_HOME = path.join(root, "home");
 const fixture = await import("./persistent-room-detached-turn-setup.js");
 gateway = fixture.gateway;
 serverPort = fixture.port;
 await fixture.startDetachedServer(undefined, "suggest-model", false, true);
 gatewayPort = (gateway.address() as AddressInfo).port;
 fixture.setSuggestionResponse(JSON.stringify(["A follow-up"]));
 await run(fixture.tempHome, fixture.port, false, fixture);
 assert.ok(supervisorChildren.some((entry) => entry.watchdog), "parent fixture watchdog was observed");
 await new Promise<void>((resolve, reject) => gateway!.close((error) => error ? reject(error) : resolve()));
 gateway = undefined;
 await rebind(gatewayPort); gatewayPort = undefined;
 await rebind(fixture.port); serverPort = undefined;
 console.log("observation smoke: startup failure, instrumented scenarios and cleanup passed");
} finally {
 const errors: unknown[] = [];
 const attempt = async (fn: () => void | Promise<void>) => { try { await fn(); } catch (error) { errors.push(error); } };
 if (interval) clearInterval(interval);
 await attempt(async () => {
  if (child && child.exitCode === null && child.signalCode === null) {
   try { process.kill(-child.pid!, "SIGKILL"); } catch (error: any) { if (error.code !== "ESRCH") throw error; }
   await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("child reap timed out")), 5000);
    child!.once("close", () => { clearTimeout(timer); resolve(); });
   });
  }
 });
 await attempt(() => {
  if (child?.pid) {
   try { process.kill(-child.pid, 0); throw Error("owned process group survived cleanup"); } catch (error: any) { if (error.code !== "ESRCH") throw error; }
  }
 });
 for (const [pid, owned] of ownedProcesses) await attempt(async () => {
  if (!owned.closed) {
   try { process.kill(-pid, "SIGKILL"); } catch (error: any) { if (error.code !== "ESRCH") throw error; try { process.kill(pid, "SIGKILL"); } catch (inner: any) { if (inner.code !== "ESRCH") throw inner; } }
  }
  const deadline = Date.now() + 5000;
  for (;;) {
   try { process.kill(pid, 0); } catch (error: any) { if (error.code === "ESRCH") break; throw error; }
   if (Date.now() >= deadline) throw Error("owned descendant survived cleanup");
   await new Promise((resolve) => setTimeout(resolve, 50));
  }
 });
 for (const [pid, closed] of browserGroups) await attempt(async () => {
  if (!closed) try { process.kill(-pid, "SIGKILL"); } catch (error: any) { if (error.code !== "ESRCH") throw error; }
  const deadline = Date.now() + 5000;
  for (;;) {
   try { process.kill(-pid, 0); } catch (error: any) { if (error.code === "ESRCH") break; throw error; }
   if (Date.now() >= deadline) throw Error("browser process group survived cleanup");
   await new Promise((resolve) => setTimeout(resolve, 50));
  }
 });
 await attempt(async () => {
  for (const entry of supervisorChildren.filter((entry) => entry.watchdog)) { entry.process.ref(); entry.process.stdin?.end(); }
  let timer: NodeJS.Timeout | undefined;
  try {
   await Promise.race([
    Promise.all(supervisorChildren.map((entry) => entry.closed)),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error("supervisor children did not close")), 10000); }),
   ]);
   assert.ok(!supervisorTrackingFailed, "supervisor process tracking had no errors");
  } finally { if (timer) clearTimeout(timer); }
 });
 diagnosticsChannel.unsubscribe("child_process", trackSupervisorChild);
 await attempt(async () => { if (sentinel?.listening) await close(sentinel); });
 await attempt(async () => { if (gateway?.listening) { gatewayPort = (gateway.address() as AddressInfo).port; gateway.closeAllConnections(); await new Promise<void>((resolve, reject) => gateway!.close((error) => error ? reject(error) : resolve())); } });
 await attempt(async () => { if (sentinelPort !== undefined) await rebind(sentinelPort); });
 await attempt(async () => { if (gatewayPort !== undefined) await rebind(gatewayPort); });
 await attempt(async () => { if (serverPort !== undefined) await rebind(serverPort); });
 await attempt(() => { fs.rmSync(root, { recursive: true, force: true }); assert.ok(!fs.existsSync(root), "temporary root removed"); });
 if (errors.length) throw new AggregateError(errors, "parent cleanup failed");
}
