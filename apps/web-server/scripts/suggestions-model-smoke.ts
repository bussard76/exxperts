import fs from "node:fs";
import path from "node:path";
import { type AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { agentDir, assert, createRoom, gateway, gatewayRequests, productAppRoot, putThread, reportDetachedFailure, requestJson, setSuggestionResponse, SLOW_MARKER, spawnDetachedServer, startDetachedServer, stopDetachedServer, WsHarness } from "./persistent-room-detached-turn-setup.js";

try {
 await startDetachedServer(undefined, "suggest-model", false, true);
 const address = gateway.address() as AddressInfo;
 const modelsPath = path.join(agentDir, "models.json");
 const models = JSON.parse(fs.readFileSync(modelsPath, "utf8"));
 const authPath = path.join(agentDir, "auth.json");
 const auth = JSON.parse(fs.readFileSync(authPath, "utf8"));
 for (const [provider, ids] of Object.entries({ "openai-codex": ["gpt-6.1-sol", "gpt-6-luna"], anthropic: ["claude-opus-5-5", "claude-haiku-5-5"], "anthropic-api-key": ["claude-opus-5-5", "claude-haiku-5-5"] })) {
  models.providers[provider] = { baseUrl: `http://127.0.0.1:${address.port}/${provider}/v1`, api: "openai-completions", models: ids.map((id) => ({ id, name: id, reasoning: true, contextWindow: 128000, maxTokens: 16384 })) };
  auth[provider] = { type: "api_key", key: `synthetic-${provider}` };
 }
 fs.writeFileSync(modelsPath, JSON.stringify(models));
 fs.writeFileSync(authPath, JSON.stringify(auth));
 fs.writeFileSync(path.join(productAppRoot, "built-in-ai-profile-preferences.json"), JSON.stringify({ version: 1, profiles: { "chatgpt-codex": { learnModel: "gpt-6.1-sol" }, anthropic: { learnModel: "claude-opus-5-5" } } }));
 fs.writeFileSync(path.join(productAppRoot, "custom-ai-profiles.json"), JSON.stringify({ version: 1, profiles: [{ id: "custom-anthropic-api-key", providerId: "anthropic-api-key", label: "Synthetic Key", roomModels: ["claude-opus-5-5"], learnModel: "claude-opus-5-5", reviewMemoryModel: "claude-opus-5-5" }] }));
 const missingMarker = path.join(productAppRoot, "missing-synthetic-model.json");
 await spawnDetachedServer({ silenceMs: 8000, limitMs: 120000 }, { T24_MISSING_MODEL_MARKER: missingMarker }, [fileURLToPath(new URL("./suggestions-model-registry-preload.ts", import.meta.url))]);
 setSuggestionResponse('["A follow-up"]');
 const failures: string[] = [];
 for (const [provider, answerModel, expectedModel, withoutProfile] of [["openai-codex", "gpt-6.1-sol", "gpt-6-luna", false], ["anthropic", "claude-opus-5-5", "claude-haiku-5-5", false], ["anthropic-api-key", "claude-opus-5-5", "claude-haiku-5-5", false], ["anthropic-api-key", "claude-opus-5-5", "claude-haiku-5-5", true]] as const) {
  try {
  const room = await createRoom(`Synthetic ${provider}${withoutProfile ? " no profile" : ""}`);
  const picked = await requestJson(`/api/persistent-agents/${room}/models`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversation: { provider, model: answerModel } }) });
  assert(picked.status === 200, `${provider} answer model selected: ${JSON.stringify(picked.body)}`);
  const thread = `thread_${provider}${withoutProfile ? "_no_profile" : ""}`;
  await putThread(room, thread, []);
  const socket = await WsHarness.connect(room, thread, { modelProvider: provider, model: answerModel });
  await socket.waitFor((frame) => frame.type === "ready", `${provider} ready`);
  if (withoutProfile) fs.writeFileSync(path.join(productAppRoot, "custom-ai-profiles.json"), JSON.stringify({ version: 1, profiles: [] }));
  const before = gatewayRequests.length;
  socket.send({ type: "prompt", text: "A synthetic question" });
  const completed = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", `${provider} completion`, 0, 10000);
  await socket.waitFor((frame) => frame.type === "suggestions", `${provider} suggestions`, completed, 3000);
  const calls = gatewayRequests.slice(before).filter((entry) => entry.suggestion);
  if (calls[0]?.request?.reasoningEffort !== undefined) failures.push(`${provider} thinking was ${calls[0].request.reasoningEffort}`);
  assert(calls.length === 1 && calls[0]!.model === expectedModel && calls[0]!.endpoint === `/${provider}/v1/chat/completions`, `${provider} selects ${expectedModel} once on its own endpoint; got ${JSON.stringify(calls)}`);
  assert(calls[0]!.request?.reasoningEffort === undefined, `${provider} disables thinking`);
  const beforeMissing = gatewayRequests.length;
  socket.send({ type: "prompt", text: `Synthetic missing model ${SLOW_MARKER}` });
  await socket.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", `${provider} held answer for missing model`, completed + 1);
  const missingHeld = gatewayRequests.slice(beforeMissing).find((entry) => entry.slow && !entry.suggestion)!;
  fs.writeFileSync(missingMarker, JSON.stringify({ provider, model: expectedModel }));
  missingHeld.release();
  const missingComplete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", `${provider} missing model completion`, completed + 1, 10000);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert(!gatewayRequests.slice(beforeMissing).some((entry) => entry.suggestion), `${provider} makes no suggestion call when its selected model is absent`);
  fs.unlinkSync(missingMarker);
  const beforeAuth = gatewayRequests.length;
  socket.send({ type: "prompt", text: `Synthetic missing auth ${SLOW_MARKER}` });
  await socket.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", `${provider} held answer`, missingComplete + 1);
  const held = gatewayRequests.slice(beforeAuth).find((entry) => entry.slow && !entry.suggestion)!;
  const authBefore = fs.readFileSync(authPath, "utf8");
  const withoutAuth = JSON.parse(authBefore);
  delete withoutAuth[provider];
  fs.writeFileSync(authPath, JSON.stringify(withoutAuth));
  held.release();
  await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", `${provider} unauthenticated completion`, missingComplete + 1, 10000);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert(!gatewayRequests.slice(beforeAuth).some((entry) => entry.suggestion), `${provider} makes no suggestion call without its auth`);
  fs.writeFileSync(authPath, authBefore);
  socket.close();
  } catch (error) { failures.push(String(error)); }
 }
 const gatewayRoom = await createRoom("Synthetic gateway mismatch");
 const gatewayThread = "gateway_mismatch";
 await putThread(gatewayRoom, gatewayThread, []);
 const gatewaySocket = await WsHarness.connect(gatewayRoom, gatewayThread);
 await gatewaySocket.waitFor((frame) => frame.type === "ready", "gateway mismatch ready");
 const gatewayBefore = gatewayRequests.length;
 gatewaySocket.send({ type: "prompt", text: `Synthetic mismatched lock ${SLOW_MARKER}` });
 await gatewaySocket.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "gateway held answer");
 const gatewayHeld = gatewayRequests.slice(gatewayBefore).find((entry) => entry.slow && !entry.suggestion)!;
 fs.writeFileSync(missingMarker, JSON.stringify({ provider: "openai-compatible", mismatch: "anthropic" }));
 gatewayHeld.release();
 await gatewaySocket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "gateway mismatch completion");
 await new Promise((resolve) => setTimeout(resolve, 500));
 assert(!gatewayRequests.slice(gatewayBefore).some((entry) => entry.suggestion), "a mismatched lock makes no wrong-provider call");
 fs.unlinkSync(missingMarker);
 gatewaySocket.close();
 assert(failures.length === 0, failures.join("\n"));
} catch (error) { reportDetachedFailure(error); } finally { await stopDetachedServer(); }
