import { strict as assert } from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { createRoom, productAppRoot, putThread, reportDetachedFailure, serverOutput, setSuggestionResponse, startDetachedServer, stopDetachedServer, waitUntil, WsHarness } from "./persistent-room-detached-turn-setup.js";

try {
 await startDetachedServer(undefined, { env: { EXXETA_SUGGESTION_PHASES: "1" } });
 const room = await createRoom("Synthetic Diagnostics Room");
 const thread = "synthetic_diagnostics";
 await putThread(room, thread, []);
 const socket = await WsHarness.connect(room, thread);
 await socket.waitFor((frame) => frame.type === "ready", "ready");
 for (const [response, outcome] of [['["PRIVATE_RESULT"]', 'success'], ['["broken"', 'invalid']] as const) {
  setSuggestionResponse(response);
  const start = socket.frames.length;
  socket.send({ type: "prompt", text: "PRIVATE_QUESTION" });
  const complete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "completion", start);
  await socket.waitFor((frame) => frame.type === "suggestions", "result", complete);
  await waitUntil(() => serverOutput.join("").split("\n").some((line) => line.startsWith('{"event":"suggestion_phase",') && JSON.parse(line).outcome === outcome), `diagnostic ${outcome}`, 10000);
 }
 const profilePath = path.join(productAppRoot, "openai-compatible-ai-profile.json");
 const profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));
 profile.maintenanceModel = "missing-synthetic-model";
 fs.writeFileSync(profilePath, JSON.stringify(profile));
 const start = socket.frames.length;
 socket.send({ type: "prompt", text: "PRIVATE_PREFLIGHT" });
 await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "preflight completion", start);
 await waitUntil(() => serverOutput.join("").split("\n").some((line) => line.startsWith('{"event":"suggestion_phase",') && JSON.parse(line).outcome === "preflight_model"), "preflight diagnostic", 10000);
 const lines = serverOutput.join("").split("\n").filter((line) => line.startsWith('{"event":"suggestion_phase",'));
 assert.equal(lines.length, 3);
 for (const line of lines) {
  const record = JSON.parse(line);
  assert.deepEqual(Object.keys(record).sort(), ["answerLength", "callMs", "contextLength", "deliveryMs", "event", "items", "lastTextToCompleteMs", "outcome", "preflightMs", "sequence"].sort());
  assert.ok(!/PRIVATE|synthetic_diagnostics|Synthetic Diagnostics|roomId|answerId|token|path/i.test(line));
  assert.ok(Number.isInteger(record.sequence) && record.sequence > 0);
  for (const key of ["answerLength", "callMs", "contextLength", "deliveryMs", "items", "preflightMs"]) assert.ok(Number.isFinite(record[key]) && record[key] >= 0);
  assert.ok(record.lastTextToCompleteMs === null || (Number.isFinite(record.lastTextToCompleteMs) && record.lastTextToCompleteMs >= 0));
 }
 assert.notEqual(JSON.parse(lines[0]!).sequence, JSON.parse(lines[1]!).sequence);
 console.log(lines.join("\n"));
 socket.close();
} catch (error) { reportDetachedFailure(error); } finally { await stopDetachedServer(); }
