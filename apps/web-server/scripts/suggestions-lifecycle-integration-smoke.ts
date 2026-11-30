import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { observations } from "./suggestions-observation-recorder.js";
import { chromium, type Page } from "playwright";
import { SMOKE_AUTH_TOKEN } from "./smoke-server-process.js";
import { baseUrl, createRoom, EMPTY_MARKER, gatewayRequests, putThread, reportDetachedFailure, requestJson, setSuggestionResponse, SLOW_MARKER, syncObservationGateway, startDetachedServer, stopDetachedServer, waitDetached, waitUntil, WsHarness } from "./persistent-room-detached-turn-setup.js";

const completionTimes = new WeakMap<object, number>();
type Observation = { received: any[]; sent: any[] };
function observe(page: Page): Observation[] {
 const sockets: Observation[] = [];
 page.on("websocket", (socket) => {
  const entry: Observation = { received: [], sent: [] };
  sockets.push(entry);
  socket.on("framereceived", ({ payload }) => { try { const frame = JSON.parse(String(payload)); if (frame.type === "answer_lifecycle" && frame.phase === "complete") completionTimes.set(frame, performance.now()); entry.received.push(frame); } catch {} });
  socket.on("framesent", ({ payload }) => { try { entry.sent.push(JSON.parse(String(payload))); } catch {} });
 });
 return sockets;
}
function verifyDelivery(roomId: string, threadId: string, answerId: string) {
 const matches = observations.filter((entry) => entry.roomId === roomId && entry.threadId === threadId && entry.answerId === answerId);
 const expected = [["emission", "answer_lifecycle"], ["write", "answer_lifecycle"], ["emission", "suggestions"], ["write", "suggestions"]];
 const selected = matches.filter((entry) => entry.kind === "emission" || entry.kind === "write");
 assert.deepEqual(selected.map((entry) => [entry.kind, entry.type]), expected, "emission and real server socket write attempts precede browser receipt");
 assert.equal(selected[0]!.phase, "complete");
 assert.equal(selected[1]!.phase, "complete");
}
async function enter(page: Page, name: string) {
 await page.goto(`${baseUrl}/auth/session?token=${SMOKE_AUTH_TOKEN}`);
 await page.waitForLoadState("networkidle");
 const dismiss = page.locator(".whats-new-close");
 if (await dismiss.count()) await dismiss.click();
 await page.locator(".persistent-agent-card").filter({ hasText: name }).getByRole("button", { name: /^(Enter|Resume)$/ }).click();
}
async function promptSocket(sockets: Observation[], text: string): Promise<Observation> {
 await waitUntil(() => sockets.some((socket) => socket.sent.some((frame) => frame.type === "prompt" && frame.text === text)), "prompt socket", 10000);
 return sockets.find((socket) => socket.sent.some((frame) => frame.type === "prompt" && frame.text === text))!;
}
const browserChildren: Array<{ pid: number; closed: Promise<void> }> = [];
let browserTrackingFailed = false;
async function launchBrowser() {
 if (!process.env.T24_OBSERVATION_CHILD) return chromium.launch();
 const descriptor = Object.getOwnPropertyDescriptor(childProcess, "spawn")!;
 try {
  Object.defineProperty(childProcess, "spawn", { ...descriptor, value: function(this: unknown, ...args: any[]) {
   const spawned = Reflect.apply(descriptor.value, this, args) as childProcess.ChildProcess;
   try {
    if (!spawned.pid) throw Error("browser process has no pid");
    const pid = spawned.pid as number;
    const closed = new Promise<void>((resolve) => spawned.once("close", () => { process.send?.({ kind: "browserClosed", pid }); resolve(); }));
    browserChildren.push({ pid, closed });
    process.send?.({ kind: "browserStarted", pid });
   } catch { browserTrackingFailed = true; }
   return spawned;
  }});
  return await chromium.launch({ executablePath: process.env.T24_BROWSER_EXECUTABLE });
 } finally {
  Object.defineProperty(childProcess, "spawn", descriptor);
  assert.deepEqual(Object.getOwnPropertyDescriptor(childProcess, "spawn"), descriptor);
  assert.ok(!browserTrackingFailed && browserChildren.length > 0, "browser process supervision installed");
 }
}
try {
 process.env.EXXPERTS_SCHEDULER_PREFLIGHT_LOOP_INTERVAL_MS = "1000";
 process.env.EXXPERTS_SCHEDULER_EXECUTION_LOOP_INTERVAL_MS = "1000";
 if (!process.env.T24_OBSERVATION_CHILD) await startDetachedServer(undefined, "suggest-model");
 setSuggestionResponse(JSON.stringify(["A follow-up"]));
 if (process.env.T24_OBSERVATION_CHILD) process.send?.({ kind: "suggestionResponse", value: JSON.stringify(["A follow-up"]) });
 const browser = await launchBrowser();
 try {
  const room = await createRoom("Adoption Room");
  const original = await browser.newPage();
  const originalSockets = observe(original);
  await enter(original, "Adoption Room");
  await waitUntil(() => originalSockets.some((socket) => socket.received.some((frame) => frame.type === "ready" && frame.persistentAgentId === room)), "original ready", 10000);
  const prompt = `Continue this story ${SLOW_MARKER}`;
  const requestStart = gatewayRequests.length;
  const box = original.locator(".composer textarea").first();
  await box.fill(prompt);
  await box.press("Enter");
  const originalSocket = await promptSocket(originalSockets, prompt);
  const ready = originalSocket.received.find((frame) => frame.type === "ready" && frame.persistentAgentId === room);
  assert.ok(ready);
  await waitUntil(() => originalSocket.received.some((frame) => frame.type === "event" && frame.event?.type === "message_update"), "original answer begins", 10000);
  const originalTurns = observations.filter((entry) => entry.kind === "turn" && entry.roomId === room && entry.threadId === ready.conversationId);
  if (process.env.T24_OBSERVATION_CHILD) {
   assert.equal(originalTurns.length, 1, "exactly one original live turn is observed before departure");
   assert.ok(originalTurns[0]!.turnId && originalTurns[0]!.answerId);
  }
  await original.close();
  await waitDetached(room, "original departure");
  const other = await WsHarness.connect(room, ready.conversationId);
  await other.waitFor((frame) => frame.type === "turn_reattach", "temporary adopter");
  other.close();
  await waitDetached(room, "temporary adopter departure");
  const adopter = await browser.newPage();
  const adopterSockets = observe(adopter);
  await enter(adopter, "Adoption Room");
  await waitUntil(() => adopterSockets.some((socket) => socket.received.some((frame) => frame.type === "turn_reattach")), "browser adopts", 10000);
  const liveSocket = adopterSockets.find((socket) => socket.received.some((frame) => frame.type === "turn_reattach"))!.received;
  if (process.env.T24_OBSERVATION_CHILD) assert.equal(liveSocket.find((frame) => frame.type === "turn_reattach").turnId, originalTurns[0]!.turnId);
  const held = gatewayRequests.slice(requestStart).find((request) => request.slow && !request.suggestion)!;
  held.release();
  await waitUntil(() => liveSocket.some((frame) => frame.type === "suggestions"), "adopted suggestion", 10000);
  const completion = liveSocket.findIndex((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete");
  const result = liveSocket.findIndex((frame) => frame.type === "suggestions");
  assert.ok(completion >= 0 && result > completion);
  assert.equal(liveSocket[result].roomId, room);
  assert.equal(liveSocket[result].threadId, ready.conversationId);
  assert.ok(liveSocket[completion].answerId);
  assert.equal(liveSocket[result].answerId, liveSocket[completion].answerId);
  if (process.env.T24_OBSERVATION_CHILD) {
   assert.equal(liveSocket[completion].answerId, originalTurns[0]!.answerId);
   assert.equal(liveSocket[result].answerId, originalTurns[0]!.answerId);
   verifyDelivery(room, ready.conversationId, originalTurns[0]!.answerId!);
  }
  const visibleHint = adopter.locator('.composer textarea:visible:placeholder-shown[placeholder="A follow-up"]').first();
  await visibleHint.waitFor({ state: "visible" });
  const hintObservedAt = performance.now();
  const emission = observations.find((entry) => entry.kind === "emission" && entry.type === "answer_lifecycle" && entry.phase === "complete" && entry.answerId === liveSocket[completion].answerId && entry.roomId === room);
  if (process.env.T24_OBSERVATION_CHILD) assert.ok(emission, "successful answer completion is observed at the producer");
  const elapsed = hintObservedAt - (emission?.observedAt ?? completionTimes.get(liveSocket[completion])!);
  assert.ok(Number.isFinite(elapsed) && elapsed < 2000, `immediate fake completion to visible hint: ${elapsed.toFixed(1)} ms`);
  console.log(`fake completion to visible hint: ${elapsed.toFixed(1)} ms`);
  const adopterBox = adopter.locator(".composer textarea").first();
  assert.equal(await adopterBox.inputValue(), "", "the visible hint is shown on the empty composer");
  await adopterBox.fill("Synthetic text covering the placeholder");
  assert.equal(await visibleHint.count(), 0, "a filled composer does not show its placeholder");
  await adopterBox.fill("");
  await adopterBox.evaluate((element) => { element.style.visibility = "hidden"; });
  assert.equal(await visibleHint.count(), 0, "a hidden composer does not show its placeholder");
  await adopterBox.evaluate((element) => { element.style.removeProperty("visibility"); });
  assert.equal(await visibleHint.count(), 1, "the empty visible composer shows its placeholder again");
  await adopter.close();

  const ownershipRoom = await createRoom("Ownership Room");
  const owner = await browser.newPage();
  await owner.addInitScript({ content: `
   const Original = window.WebSocket;
   window.WebSocket = class extends Original {
    constructor(url, protocols) { super(url, protocols); window.ownershipSocket = this; }
   };
  ` });
  const ownerSockets = observe(owner);
  await enter(owner, "Ownership Room");
  await waitUntil(() => ownerSockets.some((socket) => socket.received.some((frame) => frame.type === "ready" && frame.persistentAgentId === ownershipRoom)), "ownership ready", 10000);
  const ownershipPrompt = `Ownership story ${SLOW_MARKER}`;
  const ownershipRequests = gatewayRequests.length;
  await owner.locator(".composer textarea").first().fill(ownershipPrompt);
  await owner.locator(".composer textarea").first().press("Enter");
  const initialOwner = await promptSocket(ownerSockets, ownershipPrompt);
  const ownershipReady = initialOwner.received.find((frame) => frame.type === "ready" && frame.persistentAgentId === ownershipRoom);
  assert.ok(ownershipReady);
  await waitUntil(() => initialOwner.received.some((frame) => frame.type === "event" && frame.event?.type === "message_update"), "ownership answer starts", 10000);
  await owner.context().setOffline(true);
  await owner.evaluate(() => (window as any).ownershipSocket.close());
  await waitDetached(ownershipRoom, "owner goes offline");
  const displaced = await WsHarness.connect(ownershipRoom, ownershipReady.conversationId);
  await displaced.waitFor((frame) => frame.type === "turn_reattach", "temporary owner adopts");
  await owner.context().setOffline(false);
  await waitUntil(() => ownerSockets.some((socket) => socket !== initialOwner && socket.received.some((frame) => frame.type === "turn_reattach")), "browser readopts", 15000);
  await displaced.waitFor((frame) => frame.type === "error" && frame.code === "room_displaced", "temporary owner displaced");
  const displacedFrom = displaced.frames.length;
  const readopted = ownerSockets.find((socket) => socket !== initialOwner && socket.received.some((frame) => frame.type === "turn_reattach"))!.received;
  gatewayRequests.slice(ownershipRequests).find((request) => request.slow && !request.suggestion)!.release();
  await waitUntil(() => readopted.some((frame) => frame.type === "suggestions"), "readopted result", 10000);
  const ownerCompletion = readopted.findIndex((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete");
  const ownerResult = readopted.findIndex((frame) => frame.type === "suggestions");
  assert.ok(ownerCompletion >= 0 && ownerResult > ownerCompletion);
  assert.equal(readopted[ownerResult].roomId, ownershipRoom);
  assert.equal(readopted[ownerResult].threadId, ownershipReady.conversationId);
  assert.equal(readopted[ownerResult].answerId, readopted[ownerCompletion].answerId);
  assert.ok(displaced.isOpen, "the other authorized socket remains connected");
  assert.ok(!displaced.frames.slice(displacedFrom).some((frame) => frame.type === "answer_lifecycle" || frame.type === "suggestions"), "the displaced socket receives neither frame");
  await owner.waitForFunction(() => document.querySelector(".composer textarea")?.getAttribute("placeholder") === "A follow-up");
  displaced.close();
  await owner.close();

  for (const kind of ["stopped", "failed"] as const) {
   const caseRoom = await createRoom(`${kind} Room`);
   const page = await browser.newPage();
   const sockets = observe(page);
   await enter(page, `${kind} Room`);
   await waitUntil(() => sockets.some((socket) => socket.received.some((frame) => frame.type === "ready" && frame.persistentAgentId === caseRoom)), `${kind} ready`, 10000);
   const text = kind === "stopped" ? `Stop this answer ${SLOW_MARKER}` : `Return an empty answer ${EMPTY_MARKER}`;
   const before = gatewayRequests.length;
   const composer = page.locator(".composer textarea").first();
   await composer.fill(text);
   await composer.press("Enter");
   const socket = (await promptSocket(sockets, text)).received;
   assert.ok(socket.some((frame) => frame.type === "ready" && frame.persistentAgentId === caseRoom));
   if (kind === "stopped") {
    await waitUntil(() => socket.some((frame) => frame.type === "event" && frame.event?.type === "message_update"), "stopped answer begins", 10000);
    await page.locator(".stop-btn").first().click();
   }
   await waitUntil(() => socket.some((frame) => frame.type === "event" && frame.event?.type === "agent_end"), `${kind} ends`, 10000);
   assert.ok(!socket.some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"), `${kind} has no successful completion`);
   assert.ok(!socket.some((frame) => frame.type === "suggestions"), `${kind} has no suggestion frame`);
   assert.ok(!gatewayRequests.slice(before).some((request) => request.suggestion), `${kind} starts no suggestion call`);
   await page.close();
  }

  const queueRoom = await createRoom("Queue Room");
  const queuePage = await browser.newPage();
  const queueSockets = observe(queuePage);
  await enter(queuePage, "Queue Room");
  await waitUntil(() => queueSockets.some((socket) => socket.received.some((frame) => frame.type === "ready" && frame.persistentAgentId === queueRoom)), "queue ready", 10000);
  const queueBox = queuePage.locator(".composer textarea").first();
  await queueBox.fill("Earlier question");
  await queueBox.press("Enter");
  const queue = (await promptSocket(queueSockets, "Earlier question")).received;
  const queueReady = queue.find((frame) => frame.type === "ready" && frame.persistentAgentId === queueRoom);
  assert.ok(queueReady);
  await waitUntil(() => queue.some((frame) => frame.type === "suggestions"), "earlier suggestion", 10000);
  const previous = queue.findIndex((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete");
  const previousResult = queue.findIndex((frame) => frame.type === "suggestions");
  assert.ok(previous >= 0 && previousResult > previous);
  assert.equal(queue[previousResult].roomId, queueRoom);
  assert.equal(queue[previousResult].threadId, queueReady.conversationId);
  assert.equal(queue[previousResult].answerId, queue[previous].answerId);
  if (process.env.T24_OBSERVATION_CHILD) verifyDelivery(queueRoom, queueReady.conversationId, queue[previous].answerId);
  const queueStart = gatewayRequests.length;
  const queueObservationStart = observations.length;
  await queueBox.fill(`A slow question ${SLOW_MARKER}`);
  await queueBox.press("Enter");
  await waitUntil(() => queue.slice(previous + 1).some((frame) => frame.type === "event" && frame.event?.type === "message_update"), "queued answer starts", 10000);
  await queueBox.fill("A queued question");
  await queueBox.press("Enter");
  await waitUntil(() => queue.some((frame) => frame.type === "steer_waiting"), "queued message accepted", 10000);
  const queuedTurns = observations.slice(queueObservationStart).filter((entry) => entry.kind === "turn" && entry.roomId === queueRoom && entry.threadId === queueReady.conversationId);
  if (process.env.T24_OBSERVATION_CHILD) {
   assert.equal(queuedTurns.length, 1, "exactly one slow turn is observed");
   assert.ok(queuedTurns[0]!.turnId && queuedTurns[0]!.answerId);
  }
  const acceptedSteerId = queue.find((frame) => frame.type === "steer_waiting").id;
  assert.ok(acceptedSteerId);
  gatewayRequests.slice(queueStart).find((request) => request.slow && !request.suggestion)!.release();
  await waitUntil(() => gatewayRequests.slice(queueStart).filter((request) => request.slow && !request.suggestion).length >= 2, "queued answer starts", 10000);
  const taken = observations.slice(queueObservationStart).filter((entry) => entry.kind === "steer-taken" && entry.roomId === queueRoom && entry.threadId === queueReady.conversationId && entry.turnId === queuedTurns[0]?.turnId);
  if (process.env.T24_OBSERVATION_CHILD) {
   assert.equal(taken.length, 1, "exactly one accepted steer is taken in the slow turn");
   assert.equal(taken[0]!.steerId, acceptedSteerId);
   assert.ok(taken[0]!.answerId);
   assert.notEqual(taken[0]!.answerId, queuedTurns[0]!.answerId);
  }
  gatewayRequests.slice(queueStart).filter((request) => request.slow && !request.suggestion)[1]!.release();
  await waitUntil(() => queue.slice(previousResult + 1).some((frame) => frame.type === "suggestions"), "queued result", 10000);
  const finalCompletion = queue.findIndex((frame, index) => index > previous && frame.type === "answer_lifecycle" && frame.phase === "complete");
  const finalResult = queue.findIndex((frame, index) => index > previousResult && frame.type === "suggestions");
  assert.ok(finalCompletion > previous && finalResult > finalCompletion);
  assert.ok(!queue.slice(previous + 1, finalCompletion).some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"));
  assert.notEqual(queue[finalCompletion].answerId, queue[previous].answerId);
  assert.equal(queue[finalResult].answerId, queue[finalCompletion].answerId);
  if (process.env.T24_OBSERVATION_CHILD) {
   assert.equal(queue[finalCompletion].answerId, taken[0]!.answerId);
   assert.equal(queue[finalResult].answerId, taken[0]!.answerId);
   assert.ok(!queue.slice(previousResult + 1, finalResult + 1).some((frame) => (frame.type === "suggestions" || (frame.type === "answer_lifecycle" && frame.phase === "complete")) && frame.answerId === queuedTurns[0]!.answerId), "suppressed answer never appears through final result");
   assert.ok(!observations.slice(queueObservationStart).some((entry) => (entry.kind === "emission" || entry.kind === "write") && entry.roomId === queueRoom && entry.threadId === queueReady.conversationId && entry.answerId === queuedTurns[0]!.answerId && (entry.type === "suggestions" || entry.phase === "complete")), "suppressed answer has no emission or write through final result");
  }
  assert.equal(queue[finalResult].roomId, queueRoom);
  assert.equal(queue[finalResult].threadId, queueReady.conversationId);
  await queuePage.waitForFunction(() => document.querySelector(".composer textarea")?.getAttribute("placeholder") === "A follow-up");
  await queuePage.getByRole("button", { name: "Forget", exact: true }).click();
  await queuePage.getByRole("alertdialog").getByRole("button", { name: "Forget", exact: true }).click();
  await waitUntil(() => queueSockets.some((socket) => socket.received.some((frame) => frame.type === "ready" && frame.persistentAgentId === queueRoom && frame.conversationId !== queueReady.conversationId)), "new thread ready", 10000);
  assert.notEqual(await queueBox.getAttribute("placeholder"), "A follow-up", "changing threads clears the real suggestion");
  setSuggestionResponse(JSON.stringify(["New thread idea"]));
  if (process.env.T24_OBSERVATION_CHILD) process.send?.({ kind: "suggestionResponse", value: JSON.stringify(["New thread idea"]) });
  await queueBox.fill("A fresh thread question");
  await queueBox.press("Enter");
  const newThreadSocket = (await promptSocket(queueSockets, "A fresh thread question")).received;
  const newThreadReady = newThreadSocket.find((frame) => frame.type === "ready" && frame.persistentAgentId === queueRoom);
  assert.ok(newThreadReady && newThreadReady.conversationId !== queueReady.conversationId);
  await waitUntil(() => newThreadSocket.some((frame) => frame.type === "suggestions" && frame.items?.[0] === "New thread idea"), "new thread suggestion", 10000);
  await queuePage.waitForFunction(() => document.querySelector(".composer textarea")?.getAttribute("placeholder") === "New thread idea");
  await createRoom("Other Room");
  await queuePage.locator(".sidebar-home-btn").click();
  await queuePage.locator(".persistent-agent-card").filter({ hasText: "Other Room" }).getByRole("button", { name: "Enter" }).click();
  await queueBox.waitFor();
  assert.notEqual(await queueBox.getAttribute("placeholder"), "New thread idea", "changing rooms clears the real suggestion");
  await queuePage.close();

  const backgroundRoom = await createRoom("Background Room");
  const backgroundModel = { provider: "openai-compatible", model: "room-model" };
  const pinned = await requestJson(`/api/persistent-agents/${backgroundRoom}/models`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversation: backgroundModel, memory: backgroundModel }) });
  assert.equal(pinned.status, 200);
  await putThread(backgroundRoom, "background_observer", []);
  const backgroundObserver = await WsHarness.connect(backgroundRoom, "background_observer");
  await backgroundObserver.waitFor((frame) => frame.type === "ready", "background observer ready");
  await waitUntil(() => gatewayRequests.every((request) => request.finished || request.aborted), "earlier fake requests settled", 10000);
  const backgroundRequests = gatewayRequests.length;
  const backgroundObservationStart = observations.length;
  const job = await requestJson(`/api/persistent-agents/${backgroundRoom}/schedules`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Invented task", type: "once", schedule: "+1s", prompt: "Prepare a short fictional summary.", enabled: true }) });
  assert.ok(job.status === 200 || job.status === 201);
  const jobId = job.body?.job?.id;
  assert.ok(jobId);
  await waitUntil(async () => {
   const runs = (await requestJson(`/api/persistent-agents/${backgroundRoom}/background-runs`)).body?.runs ?? [];
   return runs.some((run: any) => run.status === "deferred" && run.reason === "room_in_use");
  }, "open room defers background work", 20000);
  const deferredRuns = (await requestJson(`/api/persistent-agents/${backgroundRoom}/background-runs`)).body?.runs ?? [];
  assert.ok(deferredRuns.some((run: any) => run.source?.scheduleId === jobId && run.status === "deferred" && run.reason === "room_in_use"), "the exact scheduled job was deferred");
  backgroundObserver.close();
  let backgroundThread = "";
  let completedRun: any;
  await waitUntil(async () => {
   const runs = (await requestJson(`/api/persistent-agents/${backgroundRoom}/background-runs`)).body?.runs ?? [];
   completedRun = runs.find((run: any) => run.source?.scheduleId === jobId && /completed|succeeded/i.test(String(run.status)));
   backgroundThread = String(completedRun?.target?.threadId ?? "");
   return backgroundThread !== "";
  }, "scheduled background answer completes", 90000);
  assert.notEqual(backgroundThread, "background_observer");
  assert.ok(completedRun.runId && completedRun.roomId === backgroundRoom && completedRun.target?.roomId === backgroundRoom && completedRun.source.scheduleId === jobId);
  if (process.env.T24_OBSERVATION_CHILD) await waitUntil(() => gatewayRequests.slice(backgroundRequests).some((request) => request.syntheticBackground && request.finished), "the exact scheduled fake request finished", 10000);
  if (process.env.T24_OBSERVATION_CHILD) assert.ok(!observations.slice(backgroundObservationStart).some((entry) => (entry.kind === "emission" || entry.kind === "write") && entry.roomId === backgroundRoom && entry.threadId === backgroundThread), "unled scheduled run emits and writes no suggestion frames");
  assert.ok(gatewayRequests.slice(backgroundRequests).some((request) => !request.suggestion && request.finished), "the background answer reached the local model");
  await syncObservationGateway();
  assert.ok(!gatewayRequests.slice(backgroundRequests).some((request) => request.suggestion), "the unled background answer made no suggestion call");
  const afterBackground = await WsHarness.connect(backgroundRoom, "background_observer");
  await afterBackground.waitFor((frame) => frame.type === "ready", "post-background observer ready");
  assert.ok(!afterBackground.frames.some((frame) => frame.type === "answer_lifecycle" || frame.type === "suggestions"), "connecting after background completion replays neither frame");
  afterBackground.close();
 } finally {
  await browser.close();
  if (process.env.T24_OBSERVATION_CHILD) await Promise.race([
   Promise.all(browserChildren.map((entry) => entry.closed)),
   new Promise<never>((_, reject) => { const timer = setTimeout(() => reject(Error("browser processes did not close")), 10000); timer.unref(); }),
  ]);
 }
} catch (error) { reportDetachedFailure(error); } finally { if (!process.env.T24_OBSERVATION_CHILD) await stopDetachedServer(); }
