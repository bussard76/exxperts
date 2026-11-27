import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { SMOKE_AUTH_TOKEN } from "./smoke-server-process.js";
import { baseUrl, createRoom, EMPTY_MARKER, gatewayRequests, putThread, reportDetachedFailure, requestJson, setSuggestionResponse, SLOW_MARKER, startDetachedServer, stopDetachedServer, waitDetached, waitUntil, WsHarness } from "./persistent-room-detached-turn-setup.js";

type Observation = { received: any[]; sent: any[] };
function observe(page: Page): Observation[] {
 const sockets: Observation[] = [];
 page.on("websocket", (socket) => {
  const entry: Observation = { received: [], sent: [] };
  sockets.push(entry);
  socket.on("framereceived", ({ payload }) => { try { entry.received.push(JSON.parse(String(payload))); } catch {} });
  socket.on("framesent", ({ payload }) => { try { entry.sent.push(JSON.parse(String(payload))); } catch {} });
 });
 return sockets;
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
try {
 process.env.EXXPERTS_SCHEDULER_PREFLIGHT_LOOP_INTERVAL_MS = "1000";
 process.env.EXXPERTS_SCHEDULER_EXECUTION_LOOP_INTERVAL_MS = "1000";
 await startDetachedServer(undefined, "suggest-model");
 setSuggestionResponse(JSON.stringify(["A follow-up"]));
 const browser = await chromium.launch();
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
  await adopter.waitForFunction(() => document.querySelector(".composer textarea")?.getAttribute("placeholder") === "A follow-up");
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
  const queueStart = gatewayRequests.length;
  await queueBox.fill(`A slow question ${SLOW_MARKER}`);
  await queueBox.press("Enter");
  await waitUntil(() => queue.slice(previous + 1).some((frame) => frame.type === "event" && frame.event?.type === "message_update"), "queued answer starts", 10000);
  await queueBox.fill("A queued question");
  await queueBox.press("Enter");
  await waitUntil(() => queue.some((frame) => frame.type === "steer_waiting"), "queued message accepted", 10000);
  gatewayRequests.slice(queueStart).find((request) => request.slow && !request.suggestion)!.release();
  await waitUntil(() => gatewayRequests.slice(queueStart).filter((request) => request.slow && !request.suggestion).length >= 2, "queued answer starts", 10000);
  gatewayRequests.slice(queueStart).filter((request) => request.slow && !request.suggestion)[1]!.release();
  await waitUntil(() => queue.slice(previousResult + 1).some((frame) => frame.type === "suggestions"), "queued result", 10000);
  const finalCompletion = queue.findIndex((frame, index) => index > previous && frame.type === "answer_lifecycle" && frame.phase === "complete");
  const finalResult = queue.findIndex((frame, index) => index > previousResult && frame.type === "suggestions");
  assert.ok(finalCompletion > previous && finalResult > finalCompletion);
  assert.ok(!queue.slice(previous + 1, finalCompletion).some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"));
  assert.notEqual(queue[finalCompletion].answerId, queue[previous].answerId);
  assert.equal(queue[finalResult].answerId, queue[finalCompletion].answerId);
  assert.equal(queue[finalResult].roomId, queueRoom);
  assert.equal(queue[finalResult].threadId, queueReady.conversationId);
  await queuePage.waitForFunction(() => document.querySelector(".composer textarea")?.getAttribute("placeholder") === "A follow-up");
  await queuePage.getByRole("button", { name: "Forget", exact: true }).click();
  await queuePage.getByRole("alertdialog").getByRole("button", { name: "Forget", exact: true }).click();
  await waitUntil(() => queueSockets.some((socket) => socket.received.some((frame) => frame.type === "ready" && frame.persistentAgentId === queueRoom && frame.conversationId !== queueReady.conversationId)), "new thread ready", 10000);
  assert.notEqual(await queueBox.getAttribute("placeholder"), "A follow-up", "changing threads clears the real suggestion");
  setSuggestionResponse(JSON.stringify(["New thread idea"]));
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
  const backgroundRequests = gatewayRequests.length;
  const job = await requestJson(`/api/persistent-agents/${backgroundRoom}/schedules`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Invented task", type: "once", schedule: "+1s", prompt: "Prepare a short fictional summary.", enabled: true }) });
  assert.ok(job.status === 200 || job.status === 201);
  await waitUntil(async () => {
   const runs = (await requestJson(`/api/persistent-agents/${backgroundRoom}/background-runs`)).body?.runs ?? [];
   return runs.some((run: any) => run.status === "deferred" && run.reason === "room_in_use");
  }, "open room defers background work", 20000);
  backgroundObserver.close();
  let backgroundThread = "";
  await waitUntil(async () => {
   const runs = (await requestJson(`/api/persistent-agents/${backgroundRoom}/background-runs`)).body?.runs ?? [];
   backgroundThread = String(runs.find((run: any) => /completed|succeeded/i.test(String(run.status)))?.target?.threadId ?? "");
   return backgroundThread !== "";
  }, "scheduled background answer completes", 90000);
  assert.notEqual(backgroundThread, "background_observer");
  assert.ok(gatewayRequests.slice(backgroundRequests).some((request) => !request.suggestion && request.finished), "the background answer reached the local model");
  assert.ok(!gatewayRequests.slice(backgroundRequests).some((request) => request.suggestion), "the unled background answer made no suggestion call");
  const afterBackground = await WsHarness.connect(backgroundRoom, "background_observer");
  await afterBackground.waitFor((frame) => frame.type === "ready", "post-background observer ready");
  assert.ok(!afterBackground.frames.some((frame) => frame.type === "answer_lifecycle" || frame.type === "suggestions"), "connecting after background completion replays neither frame");
  afterBackground.close();
 } finally { await browser.close(); }
} catch (error) { reportDetachedFailure(error); } finally { await stopDetachedServer(); }
