import assert from "node:assert/strict";
import { chromium } from "playwright";
import { SMOKE_AUTH_TOKEN } from "./smoke-server-process.js";
import { baseUrl, createRoom, gatewayRequests, reportDetachedFailure, setSuggestionResponse, startDetachedServer, waitUntil, stopDetachedServer } from "./persistent-room-detached-turn-setup.js";

const suggestion = "What should we explore next?";
try {
 await startDetachedServer(undefined, "suggest-model");
 setSuggestionResponse(JSON.stringify([suggestion, "Explain another detail"]));
 const room = await createRoom("Integration Room");
 const browser = await chromium.launch();
 try {
  const page = await browser.newPage();
  const frames: any[] = [];
  const sent: any[] = [];
  page.on("websocket", (socket) => {
   socket.on("framereceived", ({ payload }) => { try { frames.push(JSON.parse(String(payload))); } catch {} });
   socket.on("framesent", ({ payload }) => { try { sent.push(JSON.parse(String(payload))); } catch {} });
  });
  await page.goto(`${baseUrl}/auth/session?token=${SMOKE_AUTH_TOKEN}`);
  await page.waitForLoadState("networkidle");
  const dismiss = page.locator(".whats-new-close");
  if (await dismiss.count()) await dismiss.click();
  await page.locator(".persistent-agent-card").filter({ hasText: "Integration Room" }).getByRole("button", { name: "Enter" }).click();
  const box = page.locator(".composer textarea").first();
  await waitUntil(() => frames.some((frame) => frame.type === "ready" && frame.persistentAgentId === room), "room socket ready", 10000);
  await box.fill("Tell me something interesting");
  await box.press("Enter");
  await page.getByText("Quick answer.", { exact: false }).first().waitFor();
  await waitUntil(() => frames.some((frame) => frame.type === "suggestions"), "real suggestion frame", 10000);
  const completion = frames.findIndex((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete");
  const result = frames.findIndex((frame) => frame.type === "suggestions");
  assert.ok(completion >= 0 && result > completion, "live completion precedes the suggestion on the browser socket");
  const ready = frames.find((frame) => frame.type === "ready" && frame.persistentAgentId === room);
  assert.equal(frames[completion].roomId, room);
  assert.equal(frames[result].roomId, room);
  assert.ok(typeof ready.conversationId === "string" && ready.conversationId.length > 0);
  assert.equal(frames[result].threadId, ready.conversationId);
  assert.ok(typeof frames[completion].answerId === "string" && frames[completion].answerId.length > 0);
  assert.equal(frames[result].threadId, frames[completion].threadId);
  assert.equal(frames[result].answerId, frames[completion].answerId);
  assert.deepEqual(frames[result].items, [suggestion, "Explain another detail"]);
  const request = gatewayRequests.find((entry) => entry.suggestion);
  assert.equal(request?.model, "suggest-model");
  assert.ok(request?.finished, "the staged fake model response was delivered");
  assert.match(JSON.stringify(request?.request?.messages), /Tell me something interesting/);
  assert.match(JSON.stringify(request?.request?.messages), /Quick answer\./);
  await page.waitForFunction((expected) => document.querySelector(".composer textarea")?.getAttribute("placeholder") === expected, suggestion, { timeout: 5000 });
  const requestsBeforeAcceptance = gatewayRequests.length;
  const promptsBeforeAcceptance = sent.filter((frame) => frame.type === "prompt").length;
  assert.equal(promptsBeforeAcceptance, 1);
  await box.focus();
  await box.press("ArrowRight");
  assert.equal(await box.inputValue(), suggestion, "Right Arrow inserts the suggestion");
  await page.waitForTimeout(300);
  assert.equal(sent.filter((frame) => frame.type === "prompt").length, promptsBeforeAcceptance, "acceptance does not send another prompt");
  assert.equal(gatewayRequests.length, requestsBeforeAcceptance, "acceptance does not start another model call");
  assert.equal(await box.inputValue(), suggestion);
 } finally { await browser.close(); }
} catch (error) { reportDetachedFailure(error); } finally { await stopDetachedServer(); }
