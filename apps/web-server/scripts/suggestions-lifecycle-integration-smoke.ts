import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { SMOKE_AUTH_TOKEN } from "./smoke-server-process.js";
import { baseUrl, createRoom, EMPTY_MARKER, gatewayRequests, reportDetachedFailure, setSuggestionResponse, SLOW_MARKER, startDetachedServer, stopDetachedServer, waitDetached, waitUntil, WsHarness } from "./persistent-room-detached-turn-setup.js";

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
 } finally { await browser.close(); }
} catch (error) { reportDetachedFailure(error); } finally { await stopDetachedServer(); }
