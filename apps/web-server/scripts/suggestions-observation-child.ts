import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { installObservationLoader } from "./suggestions-observation-loader.js";
import { clearObservations, observationFailed, observations, record } from "./suggestions-observation-recorder.js";
import { baseUrl, closeDetachedSockets, DETACHED_LIMIT_OVERRIDE_MS, DETACHED_SILENCE_OVERRIDE_MS, gatewayRequests, smokeEnv, waitUntil } from "./persistent-room-detached-turn-setup.js";

process.env.T24_BROWSER_EXECUTABLE ??= chromium.executablePath();
const require = createRequire(new URL("../src/index.ts", import.meta.url));
const pluginRequire = createRequire(require.resolve("@fastify/websocket"));
assert.equal(require.resolve("ws"), pluginRequire.resolve("ws"));
const WebSocket = require("ws");
const descriptor = Object.getOwnPropertyDescriptor(WebSocket.prototype, "send")!;
const originalSend = descriptor.value;
let loader: ReturnType<typeof installObservationLoader> | undefined;
let app: any;
let installed = false;
try {
 for (let i = 0; i < 4097; i++) record({ kind: "turn", roomId: "test", threadId: "test", turnId: "test", answerId: "test" });
 assert.ok(observationFailed(), "overflow fails closed");
 assert.ok(Object.isFrozen(observations[0]), "snapshots are immutable");
 clearObservations();
 record({ kind: "turn", roomId: "", threadId: "test", turnId: "test", answerId: "test" });
 assert.ok(observationFailed(), "invalid record fails closed");
 clearObservations();
 Object.defineProperty(WebSocket.prototype, "send", { ...descriptor, value: function(this: unknown, ...args: unknown[]) {
  try {
   const frame = JSON.parse(String(args[0]));
   if (frame.type === "answer_lifecycle" || frame.type === "suggestions") record({ kind: "write", type: frame.type, roomId: frame.roomId, threadId: frame.threadId, ...(frame.phase === undefined ? {} : { phase: frame.phase }), ...(frame.answerId === undefined ? {} : { answerId: frame.answerId }) });
  } catch { /* Other frames are not observation records. */ }
  return Reflect.apply(originalSend, this, args);
 }});
 installed = true;
 loader = installObservationLoader();
 const environment = smokeEnv({ silenceMs: DETACHED_SILENCE_OVERRIDE_MS, limitMs: DETACHED_LIMIT_OVERRIDE_MS });
 for (const key of Object.keys(process.env)) if (!(key in environment)) delete process.env[key];
 Object.assign(process.env, environment);
 await import("../src/index.js");
 loader.verify();
 app = (await import("../src/server-app.js")).app;
 await waitUntil(async () => { try { return (await fetch(`${baseUrl}/healthz`)).ok; } catch { return false; } }, "instrumented server ready", 20000);
 process.send?.({ kind: "ready" });
 if (process.env.T24_OBSERVATION_FAILURE === "1") throw Error("sentinel did not prevent server readiness");
 process.on("message", (message: any) => {
  if (message?.kind !== "gateway") return;
  for (const [index, incoming] of message.requests.entries()) {
   if (!gatewayRequests[index]) gatewayRequests[index] = { ...incoming, release: (count?: number) => process.send?.({ kind: "release", index, count }), fail: () => process.send?.({ kind: "fail", index }) };
   else Object.assign(gatewayRequests[index]!, incoming);
  }
 });
 await import("./suggestions-lifecycle-integration-smoke.js");
 assert.equal(process.exitCode ?? 0, 0, "lifecycle assertions passed");
 assert.ok(!observationFailed(), "recorder had no errors or overflow");
} finally {
 const errors: unknown[] = [];
 try { closeDetachedSockets(); } catch (error) { errors.push(error); }
 try { if (app) await app.close(); } catch (error) { errors.push(error); }
 try { if (installed) Object.defineProperty(WebSocket.prototype, "send", descriptor); } catch (error) { errors.push(error); }
 try { await loader?.close(); } catch (error) { errors.push(error); }
 try {
  clearObservations();
  assert.deepEqual(Object.getOwnPropertyDescriptor(WebSocket.prototype, "send"), descriptor);
  assert.equal(observations.length, 0);
  assert.ok(!observationFailed());
 } catch (error) { errors.push(error); }
 if (!errors.length) process.send?.({ kind: "cleanup" });
 process.disconnect?.();
 if (errors.length) throw new AggregateError(errors, "child cleanup failed");
}
