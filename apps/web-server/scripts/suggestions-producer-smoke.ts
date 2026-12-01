import fs from "node:fs";
import path from "node:path";
import { assert, createRoom, EMPTY_MARKER, endFailingCase, FAILING_MARKER, gatewayRequests, getStatus, MULTIPART_MARKER, productAppRoot, putThread, reportDetachedFailure, requestJson, serverOutput, setHoldSuggestionResponse, setSuggestionResponse, SLOW_MARKER, startDetachedServer, stopDetachedServer, waitDetached, waitUntil, WsHarness } from "./persistent-room-detached-turn-setup.js";

try {
	process.env.EXXETA_STREAM_TRACE = "1";
	await startDetachedServer(undefined, "suggest-model", true);
	setSuggestionResponse('["  Next question?  ", "Another\\nquestion", "Next question?"]');
	const room = await createRoom("Suggestion Room");
	const thread = "suggestion_thread";
	await putThread(room, thread, []);
	const socket = await WsHarness.connect(room, thread);
	await socket.waitFor((frame) => frame.type === "ready", "ready");
	socket.send({ type: "prompt", text: "What comes next?" });
	const invalidate = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "invalidate", "invalidation", 0, 5000);
	const complete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "completion", invalidate, 5000);
	assert(socket.frames[complete].roomId === room && socket.frames[complete].threadId === thread && typeof socket.frames[complete].answerId === "string", "completion carries its room, thread and answer identity");
	const result = await socket.waitFor((frame) => frame.type === "suggestions", "suggestions", complete, 5000);
	assert(JSON.stringify(socket.frames[result]) === JSON.stringify({ type: "suggestions", roomId: room, threadId: thread, answerId: socket.frames[complete].answerId, items: ["Next question?", "Another question"] }), "suggestions carry the matching identity and normalized items");
	assert(!serverOutput.join("").includes('{"event":"suggestion_phase",'), "phase diagnostics are off by default");
	const tracePath = path.join(productAppRoot, "stream-traces", room, `${thread}.jsonl`);
	await waitUntil(() => fs.existsSync(tracePath) && fs.readFileSync(tracePath, "utf8").includes('"frame":"suggestions"'), "suggestion trace recorded", 10000);
	assert(!fs.readFileSync(tracePath, "utf8").includes("Next question?") && !serverOutput.join("").includes("Next question?"), "suggestion content is absent from traces and server logs");
	await waitUntil(() => fs.readFileSync(tracePath, "utf8").includes('"note":"suggestion_generation"'), "suggestion metadata trace recorded", 10000);
	const traceEntries = fs.readFileSync(tracePath, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
	const ordinaryPrompt = traceEntries.find((entry) => entry.dir === "in" && entry.frame === "prompt");
	assert(ordinaryPrompt?.text?.head === "What comes n" && ordinaryPrompt.text.tail === " comes next?", "ordinary chat trace boundaries remain available to replay");
	const successfulNotes = traceEntries.filter((entry) => entry.note === "suggestion_generation");
	assert(successfulNotes.some((entry) => entry.resultCode === "completed" && typeof entry.durationMs === "number" && entry.inputTokens === 120 && entry.outputTokens === 30), "the suggestion trace records structured success metadata");
	assert(!JSON.stringify(successfulNotes).includes("What comes") && !JSON.stringify(successfulNotes).includes("Quick answer") && !JSON.stringify(successfulNotes).includes("Next question"), "suggestion trace entries omit input context and result text");
	const request = gatewayRequests.find((entry) => entry.suggestion)?.request;
	assert(gatewayRequests.find((entry) => entry.suggestion)?.model === "suggest-model", "suggestions use the answering provider's configured Memorize model");
	assert(request?.maxTokens === 200 && (!request.tools || (Array.isArray(request.tools) && request.tools.length === 0)), "the suggestion call is tool-less and capped at 200 output tokens");
	assert(JSON.stringify(request?.messages).includes("What comes next?") && JSON.stringify(request?.messages).includes("Quick answer."), "the suggestion call contains the completed exchange");
	const usage = await requestJson(`/api/usage?agent=${room}`);
	assert(usage.body.byAgent.some((entry: any) => entry.agent === room && entry.kinds.suggestions?.turns === 1), "suggestion tokens are recorded under the room's suggestions category");

	const errorRoom = await createRoom("Suggestion Error Privacy Room");
	const errorThread = "suggestion_error_privacy";
	await putThread(errorRoom, errorThread, []);
	const errorSocket = await WsHarness.connect(errorRoom, errorThread);
	await errorSocket.waitFor((frame) => frame.type === "ready", "error privacy ready");
	setSuggestionResponse("SYNTHETIC_SUGGESTION_FAILURE");
	errorSocket.send({ type: "prompt", text: "PRIVATE_SUGGESTION_INPUT_CONTEXT" });
	const errorComplete = await errorSocket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "error privacy completion");
	const errorTracePath = path.join(productAppRoot, "stream-traces", errorRoom, `${errorThread}.jsonl`);
	await waitUntil(() => fs.existsSync(errorTracePath) && fs.readFileSync(errorTracePath, "utf8").includes('"resultCode":"error"'), "suggestion error metadata traced", 10000);
	const errorNotes = fs.readFileSync(errorTracePath, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((entry) => entry.note === "suggestion_generation");
	const suggestionLogs = serverOutput.join("").split("\n").filter((line) => line.includes("suggestion generation finished"));
	assert(errorNotes.some((entry) => entry.resultCode === "error" && typeof entry.durationMs === "number"), "suggestion failure is traced with a result code");
	assert(!JSON.stringify(errorNotes).includes("PRIVATE_") && !JSON.stringify(suggestionLogs).includes("PRIVATE_") && !JSON.stringify(suggestionLogs).includes("Next question") && !serverOutput.join("").includes("PRIVATE_SUGGESTION_PROVIDER_ERROR"), "suggestion error diagnostics omit input, result and free-text provider errors");
	assert(!errorSocket.frames.slice(errorComplete + 1).some((frame) => frame.type === "suggestions"), "a failed suggestion call stays silent");
	setSuggestionResponse('["  Next question?  ", "Another\\nquestion", "Next question?"]');
	await putThread(room, thread, [
		{ kind: "user", id: "first-user", text: "What comes next?" },
		{ kind: "assistant", id: "first-answer", text: "Quick answer." },
		{ kind: "tool", id: "private-tool", name: "fake", result: "excluded synthetic tool result" },
	]);
	const priorRequests = gatewayRequests.length;
	socket.send({ type: "prompt", text: "Another question", shown: { text: "Another question", files: [] } });
	const secondComplete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "second completion", result + 1);
	await socket.waitFor((frame) => frame.type === "suggestions", "second suggestions", secondComplete);
	const secondRequest = gatewayRequests.slice(priorRequests).find((entry) => entry.suggestion)?.request;
	const secondContext = JSON.stringify(secondRequest?.messages);
	assert(secondContext.includes("What comes next?") && secondContext.includes("Another question"), "a provably completed earlier exchange is included");
	assert(!secondContext.includes("excluded synthetic tool result"), "tool results are excluded from suggestion context");
	setSuggestionResponse('["partial"');
	socket.send({ type: "prompt", text: "A final question" });
	const invalidComplete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "invalid JSON completion", secondComplete + 1);
	const invalidResult = await socket.waitFor((frame) => frame.type === "suggestions", "invalid JSON result", invalidComplete);
	assert(JSON.stringify(socket.frames[invalidResult].items) === "[]", "invalid JSON yields an empty list");
	for (const [response, expected] of [
		['```json\n["Fence [and] \\"quotes\\""]\n```', ['Fence [and] "quotes"']],
		['Here: ["A follow-up"] Thanks.', ['A follow-up']],
		['["valid"] and ["other"]', []],
		['["valid"] and ["broken"', []],
		['["mixed", 1]', []],
		['["bad",]', []],
	] as const) {
		setSuggestionResponse(response);
		const start = socket.frames.length;
		socket.send({ type: "prompt", text: "Parse a synthetic response" });
		const completed = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "parser completion", start);
		const parsed = await socket.waitFor((frame) => frame.type === "suggestions", "parser result", completed);
		assert(JSON.stringify(socket.frames[parsed].items) === JSON.stringify(expected), `response variant produces expected items`);
	}
	setSuggestionResponse('["complete but truncated"]', "length");
	const truncatedStart = socket.frames.length;
	socket.send({ type: "prompt", text: "A truncated response" });
	const truncatedComplete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "truncated completion", truncatedStart);
	const truncatedResult = await socket.waitFor((frame) => frame.type === "suggestions", "truncated result", truncatedComplete);
	assert(JSON.stringify(socket.frames[truncatedResult].items) === "[]", "a length-stopped response is rejected even when its JSON is complete");
	const boundedStart = socket.frames.length;
	setSuggestionResponse(JSON.stringify(["x".repeat(250), " ", "second", "third", "fourth"]));
	socket.send({ type: "prompt", text: "Give me short ideas" });
	const boundedComplete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "bounded completion", boundedStart);
	const boundedResult = await socket.waitFor((frame) => frame.type === "suggestions", "bounded result", boundedComplete);
	assert(JSON.stringify(socket.frames[boundedResult].items) === JSON.stringify(["x".repeat(200), "second", "third"]), "suggestions discard empty entries, cap length and keep at most three");
	setSuggestionResponse('["Next question?"]');
	const longRequests = gatewayRequests.length;
	socket.send({ type: "prompt", text: `Long question ${"x".repeat(5000)}` });
	const longComplete = await socket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "long completion", boundedResult + 1);
	await socket.waitFor((frame) => frame.type === "suggestions", "long result", longComplete);
	const longRequest = gatewayRequests.slice(longRequests).find((entry) => entry.suggestion)?.request;
	const longContent = longRequest?.messages.find((entry: any) => entry.role === "user")?.content;
	const longContext = typeof longContent === "string" ? longContent : longContent?.map((part: any) => part.text ?? "").join("");
	assert(longContext === `User: Long question ${"x".repeat(5000)}`, "an oversized latest question is preserved intact without optional context");
	socket.close();
	const reconnected = await WsHarness.connect(room, thread);
	await reconnected.waitFor((frame) => frame.type === "ready", "reconnected ready");
	await new Promise((resolve) => setTimeout(resolve, 250));
	assert(!reconnected.frames.some((frame) => frame.type === "answer_lifecycle" || frame.type === "suggestions"), "completion and suggestions are not replayed after reconnect");
	reconnected.close();

	const adoptedRoom = await createRoom("Suggestion Adoption Room");
	const adoptedThread = "suggestion_adoption";
	await putThread(adoptedRoom, adoptedThread, []);
	const first = await WsHarness.connect(adoptedRoom, adoptedThread);
	await first.waitFor((frame) => frame.type === "ready", "first ready");
	first.send({ type: "prompt", text: `Continue the story ${SLOW_MARKER}` });
	await first.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "invalidate", "first invalidation");
	await first.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "first answer chunk");
	first.close();
	await waitDetached(adoptedRoom, "adoption");
	const second = await WsHarness.connect(adoptedRoom, adoptedThread);
	await second.waitFor((frame) => frame.type === "turn_reattach", "adopted answer");
	const third = await WsHarness.connect(adoptedRoom, adoptedThread);
	await third.waitFor((frame) => frame.type === "turn_reattach", "takeover answer");
	await second.waitFor((frame) => frame.type === "error" && frame.code === "room_displaced", "displaced adopter");
	const before = second.frames.length;
	[...gatewayRequests].reverse().find((request) => request.slow && !request.finished)?.release();
	const adoptedComplete = await third.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "adopted completion");
	const adoptedResult = await third.waitFor((frame) => frame.type === "suggestions", "adopted suggestions", adoptedComplete);
	assert(third.frames[adoptedResult].answerId === third.frames[adoptedComplete].answerId, "adopted result matches live completion");
	assert(!second.frames.slice(before).some((frame) => frame.type === "answer_lifecycle" || frame.type === "suggestions"), "displaced adopter receives no lifecycle or suggestion frames");
	third.close();

	const readoptRoom = await createRoom("Suggestion Readoption Room");
	const readoptThread = "suggestion_readoption";
	await putThread(readoptRoom, readoptThread, []);
	const departed = await WsHarness.connect(readoptRoom, readoptThread);
	await departed.waitFor((frame) => frame.type === "ready", "readoption owner ready");
	const readoptBefore = gatewayRequests.length;
	departed.send({ type: "prompt", text: `Readopt this answer ${SLOW_MARKER}` });
	await departed.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "readoption first chunk");
	departed.close();
	await waitDetached(readoptRoom, "readoption first departure");
	const temporary = await WsHarness.connect(readoptRoom, readoptThread);
	await temporary.waitFor((frame) => frame.type === "turn_reattach", "temporary adopter");
	temporary.close();
	await waitDetached(readoptRoom, "readoption second departure");
	const finalAdopter = await WsHarness.connect(readoptRoom, readoptThread);
	await finalAdopter.waitFor((frame) => frame.type === "turn_reattach", "final adopter");
	gatewayRequests.slice(readoptBefore).find((entry) => entry.slow)!.release();
	const readoptComplete = await finalAdopter.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "readopted completion");
	const readoptResult = await finalAdopter.waitFor((frame) => frame.type === "suggestions", "readopted suggestion", readoptComplete);
	assert(finalAdopter.frames[readoptResult].answerId === finalAdopter.frames[readoptComplete].answerId, "readoption keeps the answer identity until completion");
	finalAdopter.close();

	const staleRoom = await createRoom("Suggestion Cancellation Room");
	const staleThread = "suggestion_cancellation";
	await putThread(staleRoom, staleThread, []);
	const current = await WsHarness.connect(staleRoom, staleThread);
	await current.waitFor((frame) => frame.type === "ready", "cancellation ready");
	setHoldSuggestionResponse(true);
	current.send({ type: "prompt", text: "First question" });
	const oldComplete = await current.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "old completion");
	const oldId = current.frames[oldComplete].answerId;
	const countBeforeOld = gatewayRequests.length;
	await waitUntil(() => gatewayRequests.some((request, i) => i >= countBeforeOld - 1 && request.suggestion && !request.finished), "held suggestion request", 10000);
	const oldRequest = [...gatewayRequests].reverse().find((request) => request.suggestion && !request.finished)!;
	setHoldSuggestionResponse(false);
	current.send({ type: "prompt", text: "Second question" });
	const nextInvalidation = await current.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "invalidate", "new invalidation", oldComplete + 1);
	const nextComplete = await current.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "new completion", nextInvalidation);
	assert(current.frames[nextComplete].answerId !== oldId, "queued answer has a different identity");
	oldRequest.release();
	const nextResult = await current.waitFor((frame) => frame.type === "suggestions", "new result", nextComplete);
	assert(current.frames[nextResult].answerId === current.frames[nextComplete].answerId, "only the new answer receives a result");
	assert(!current.frames.slice(nextInvalidation).some((frame) => frame.type === "suggestions" && frame.answerId === oldId), "new prompt invalidates a delayed result");
	current.close();

	const unledRoom = await createRoom("Suggestion Unled Room");
	const unledThread = "suggestion_unled";
	await putThread(unledRoom, unledThread, []);
	const unled = await WsHarness.connect(unledRoom, unledThread);
	await unled.waitFor((frame) => frame.type === "ready", "unled ready");
	const unledBefore = gatewayRequests.length;
	unled.send({ type: "prompt", text: `Finish without a window ${SLOW_MARKER}` });
	await unled.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "unled answer chunk");
	unled.close();
	await waitDetached(unledRoom, "unled");
	const unledRequest = gatewayRequests.slice(unledBefore).find((request) => request.slow)!;
	unledRequest.release();
	await waitUntil(() => unledRequest.finished, "unled answer finished", 10000);
	await new Promise((resolve) => setTimeout(resolve, 500));
	assert(!gatewayRequests.slice(unledBefore).some((request) => request.suggestion), "an answer without a leading window makes no suggestion call");

	const stoppedRoom = await createRoom("Suggestion Stopped Room");
	const stoppedThread = "suggestion_stopped";
	await putThread(stoppedRoom, stoppedThread, []);
	const stopped = await WsHarness.connect(stoppedRoom, stoppedThread);
	await stopped.waitFor((frame) => frame.type === "ready", "stopped ready");
	const stoppedBefore = gatewayRequests.length;
	stopped.send({ type: "prompt", text: `Stop this answer ${SLOW_MARKER}` });
	await stopped.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "stopped answer chunk");
	stopped.send({ type: "abort" });
	await stopped.waitFor((frame) => frame.type === "event" && frame.event?.type === "agent_end", "stopped answer end");
	assert(!stopped.frames.some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"), "a stopped answer publishes no completion");
	assert(!gatewayRequests.slice(stoppedBefore).some((request) => request.suggestion), "a stopped answer makes no suggestion call");

	const emptyRoom = await createRoom("Suggestion Empty Answer Room");
	const emptyThread = "suggestion_empty";
	await putThread(emptyRoom, emptyThread, []);
	const empty = await WsHarness.connect(emptyRoom, emptyThread);
	await empty.waitFor((frame) => frame.type === "ready", "empty answer ready");
	const emptyBefore = gatewayRequests.length;
	empty.send({ type: "prompt", text: `Return nothing ${EMPTY_MARKER}` });
	await empty.waitFor((frame) => frame.type === "event" && frame.event?.type === "agent_end", "empty answer end");
	await new Promise((resolve) => setTimeout(resolve, 250));
	assert(!empty.frames.some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"), "an empty failed answer publishes no completion");
	assert(!gatewayRequests.slice(emptyBefore).some((entry) => entry.suggestion), "an empty failed answer makes no suggestion call");

	const retryRoom = await createRoom("Suggestion Retry Room");
	const retryThread = "suggestion_retry";
	await putThread(retryRoom, retryThread, []);
	const retry = await WsHarness.connect(retryRoom, retryThread);
	await retry.waitFor((frame) => frame.type === "ready", "retry ready");
	const retryTag = `${FAILING_MARKER}:suggestions`;
	const retryBefore = gatewayRequests.length;
	retry.send({ type: "prompt", text: `Retry this answer ${retryTag}` });
	await retry.waitFor((frame) => frame.type === "event" && frame.event?.type === "auto_retry_start", "retry intermediate");
	assert(!retry.frames.some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"), "retry intermediate publishes no completion");
	assert(!gatewayRequests.slice(retryBefore).some((request) => request.suggestion), "retry intermediate makes no suggestion call");
	endFailingCase(retryTag);
	const retryComplete = await retry.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "successful retry completion", 0, 30000);
	const retryResult = await retry.waitFor((frame) => frame.type === "suggestions", "successful retry result", retryComplete);
	assert(retry.frames[retryResult].answerId === retry.frames[retryComplete].answerId, "successful retry publishes one correlated result");
	assert(retry.frames.filter((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete").length === 1, "only the successful retry completes");

	const continuedRoom = await createRoom("Suggestion Continue Room");
	const continuedThread = "suggestion_continue";
	await putThread(continuedRoom, continuedThread, []);
	const continued = await WsHarness.connect(continuedRoom, continuedThread);
	await continued.waitFor((frame) => frame.type === "ready", "continue ready");
	const continuedPrompt = `A question to retry ${SLOW_MARKER}`;
	const failedBefore = gatewayRequests.length;
	continued.send({ type: "prompt", text: continuedPrompt });
	await continued.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "continue partial answer");
	await waitUntil(async () => {
		for (const entry of gatewayRequests.slice(failedBefore)) if (entry.slow && !entry.finished && !entry.aborted) entry.fail();
		return (await getStatus(continuedRoom)).activeThread?.inFlight === false;
	}, "failed answer settles", 90000);
	assert(!continued.frames.some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"), "the failed attempt publishes no successful completion");
	assert(!continued.frames.some((frame) => frame.type === "suggestions") && !gatewayRequests.slice(failedBefore).some((entry) => entry.suggestion), "the failed attempt produces no suggestions");
	await putThread(continuedRoom, continuedThread, [{ kind: "user", id: "continue-user", text: continuedPrompt }, { kind: "assistant", id: "continue-partial", text: "slow part 1." }]);
	const continueFrom = continued.frames.length;
	const continueBefore = gatewayRequests.length;
	continued.send({ type: "continue" });
	await waitUntil(() => gatewayRequests.slice(continueBefore).some((entry) => entry.slow && !entry.suggestion), "continued model request", 30000);
	gatewayRequests.slice(continueBefore).find((entry) => entry.slow && !entry.suggestion)!.release();
	const continuedComplete = await continued.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "continued completion", continueFrom, 30000);
	const continuedResult = await continued.waitFor((frame) => frame.type === "suggestions", "continued suggestions", continuedComplete);
	assert(continued.frames[continuedResult].answerId === continued.frames[continuedComplete].answerId && continued.frames.filter((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete").length === 1, "the manual retry publishes one live completion before its matching result");
	const continuedContext = JSON.stringify(gatewayRequests.slice(continueBefore).find((entry) => entry.suggestion)?.request?.messages);
	assert(continuedContext.includes(continuedPrompt), "a successful continued answer uses the original user prompt in suggestion context");

	const multipartRoom = await createRoom("Suggestion Multipart Room");
	const multipartThread = "suggestion_multipart";
	await putThread(multipartRoom, multipartThread, []);
	const multipart = await WsHarness.connect(multipartRoom, multipartThread);
	await multipart.waitFor((frame) => frame.type === "ready", "multipart ready");
	const multipartBefore = gatewayRequests.length;
	multipart.send({ type: "prompt", text: `Answer in parts ${MULTIPART_MARKER}` });
	const multipartComplete = await multipart.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "multipart completion", 0, 30000);
	const multipartResult = await multipart.waitFor((frame) => frame.type === "suggestions", "multipart suggestions", multipartComplete);
	const multipartRequest = gatewayRequests.slice(multipartBefore).find((entry) => entry.suggestion)?.request;
	const multipartContext = JSON.stringify(multipartRequest?.messages);
	assert(multipart.frames[multipartResult].answerId === multipart.frames[multipartComplete].answerId, "all answer parts share the completion identity");
	assert(multipartContext.includes("Before the tool.") && multipartContext.includes("After the tool.") && !multipartContext.includes("synthetic-tool-output"), "all assistant text parts, but no tool result, enter suggestion context");

	const overlapRoom = await createRoom("Suggestion Overlap Room");
	const overlapThread = "suggestion_overlap";
	await putThread(overlapRoom, overlapThread, []);
	const overlap = await WsHarness.connect(overlapRoom, overlapThread);
	await overlap.waitFor((frame) => frame.type === "ready", "overlap ready");
	const overlapBefore = gatewayRequests.length;
	overlap.send({ type: "prompt", text: `First answer ${SLOW_MARKER}` });
	await overlap.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "overlap answer chunk");
	const frameBeforePrompt = overlap.frames.length;
	overlap.send({ type: "prompt", text: "A newer prompt" });
	await overlap.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "invalidate", "overlap invalidation", frameBeforePrompt);
	gatewayRequests.slice(overlapBefore).find((entry) => entry.slow)!.release();
	await overlap.waitFor((frame) => frame.type === "event" && frame.event?.type === "agent_end", "overlap end");
	assert(!overlap.frames.slice(frameBeforePrompt).some((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete"), "a newer prompt prevents an older completion from reviving suggestions");
	assert(!gatewayRequests.slice(overlapBefore).some((entry) => entry.suggestion), "a superseded answer does not start generation");

	const queuedRoom = await createRoom("Suggestion Queue Room");
	const queuedThread = "suggestion_queue";
	await putThread(queuedRoom, queuedThread, []);
	const queued = await WsHarness.connect(queuedRoom, queuedThread);
	await queued.waitFor((frame) => frame.type === "ready", "queue ready");
	queued.send({ type: "prompt", text: "An earlier question" });
	const priorComplete = await queued.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "prior completion");
	await queued.waitFor((frame) => frame.type === "suggestions", "prior result", priorComplete);
	const queuedBefore = gatewayRequests.length;
	queued.send({ type: "prompt", text: `A slow question ${SLOW_MARKER}` });
	await queued.waitFor((frame) => frame.type === "event" && frame.event?.type === "message_update", "queue first chunk", priorComplete + 1);
	queued.send({ type: "steer", id: "queued-next", text: "A queued question" });
	await queued.waitFor((frame) => frame.type === "steer_waiting" && frame.id === "queued-next", "queued message accepted");
	const firstQueuedRequest = gatewayRequests.slice(queuedBefore).find((entry) => entry.slow)!;
	firstQueuedRequest.release();
	await waitUntil(() => gatewayRequests.slice(queuedBefore).filter((entry) => entry.slow && !entry.suggestion).length >= 2, "queued answer begins", 10000);
	gatewayRequests.slice(queuedBefore).filter((entry) => entry.slow && !entry.suggestion)[1]!.release();
	const queuedComplete = await queued.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "queued completion", priorComplete + 1);
	const queuedResult = await queued.waitFor((frame) => frame.type === "suggestions", "queued result", queuedComplete);
	assert(queued.frames[queuedComplete].answerId !== queued.frames[priorComplete].answerId && queued.frames[queuedResult].answerId === queued.frames[queuedComplete].answerId, "queued answers receive a fresh identity and matching result");
	assert(queued.frames.slice(priorComplete + 1, queuedComplete).every((frame) => frame.type !== "answer_lifecycle" || frame.phase !== "complete"), "only the latest queued answer completes");

	const takeoverRoom = await createRoom("Suggestion Completion Takeover Room");
	const takeoverThread = "suggestion_completion_takeover";
	await putThread(takeoverRoom, takeoverThread, []);
	const owner = await WsHarness.connect(takeoverRoom, takeoverThread);
	await owner.waitFor((frame) => frame.type === "ready", "takeover owner ready");
	setHoldSuggestionResponse(true);
	const takeoverBefore = gatewayRequests.length;
	owner.send({ type: "prompt", text: "Wait for a suggestion" });
	const ownerCompletion = await owner.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "takeover completion");
	await waitUntil(() => gatewayRequests.slice(takeoverBefore).some((entry) => entry.suggestion && !entry.finished), "takeover held request", 10000);
	const takeoverRequest = gatewayRequests.slice(takeoverBefore).find((entry) => entry.suggestion)!;
	const successor = await WsHarness.connect(takeoverRoom, takeoverThread);
	await successor.waitFor((frame) => frame.type === "ready", "takeover successor ready");
	takeoverRequest.release();
	await new Promise((resolve) => setTimeout(resolve, 500));
	assert(!owner.frames.slice(ownerCompletion + 1).some((frame) => frame.type === "suggestions"), "former owner receives no delayed suggestion after takeover");
	assert(!successor.frames.some((frame) => frame.type === "answer_lifecycle" || frame.type === "suggestions"), "a new owner does not receive a completion it did not observe live");
	setHoldSuggestionResponse(false);

	const deadlineRoom = await createRoom("Suggestion Deadline Room");
	const deadlineThread = "suggestion_deadline";
	await putThread(deadlineRoom, deadlineThread, []);
	const deadline = await WsHarness.connect(deadlineRoom, deadlineThread);
	await deadline.waitFor((frame) => frame.type === "ready", "deadline ready");
	setHoldSuggestionResponse(true);
	const deadlineBefore = gatewayRequests.length;
	deadline.send({ type: "prompt", text: "A short question" });
	const deadlineComplete = await deadline.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "deadline completion");
	await waitUntil(() => gatewayRequests.slice(deadlineBefore).some((entry) => entry.suggestion), "deadline suggestion request", 10000);
	const deadlineRequest = gatewayRequests.slice(deadlineBefore).find((entry) => entry.suggestion)!;
	await waitUntil(() => deadlineRequest.aborted, "suggestion deadline abort", 15000);
	assert(!deadline.frames.slice(deadlineComplete + 1).some((frame) => frame.type === "suggestions"), "a timed out suggestion call is silent");
	setHoldSuggestionResponse(false);

	const deletedRoom = await createRoom("Suggestion Deleted Room");
	const deletedThread = "suggestion_deleted";
	await putThread(deletedRoom, deletedThread, []);
	const deleted = await WsHarness.connect(deletedRoom, deletedThread);
	await deleted.waitFor((frame) => frame.type === "ready", "deleted room ready");
	setHoldSuggestionResponse(true);
	const deletedBefore = gatewayRequests.length;
	deleted.send({ type: "prompt", text: "Delete this synthetic room" });
	await deleted.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "deleted room completion");
	await waitUntil(() => gatewayRequests.slice(deletedBefore).some((entry) => entry.suggestion), "deleted room suggestion starts", 10000);
	const deletedRequest = gatewayRequests.slice(deletedBefore).find((entry) => entry.suggestion)!;
	deleted.close();
	await waitUntil(() => deletedRequest.aborted, "deleted room suggestion aborts", 10000);
	await waitUntil(async () => !(await getStatus(deletedRoom)).activeLock, "deleted room lock released", 10000);
	const purged = await requestJson(`/api/persistent-agents/${deletedRoom}/purge`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirmation: `DELETE ${deletedRoom} FOREVER` }) });
	assert(purged.status === 200, "the synthetic room can be deleted after its suggestion is aborted");
	assert(!deleted.frames.some((frame) => frame.type === "suggestions"), "room deletion does not deliver the cancelled suggestion");
	setHoldSuggestionResponse(false);

	const unavailableRoom = await createRoom("Suggestion Unavailable Room");
	const unavailableThread = "suggestion_unavailable";
	await putThread(unavailableRoom, unavailableThread, [
		{ kind: "user", id: "u-previous", text: "A previous question" },
		{ kind: "assistant", id: "a-previous", text: "A previous answer" },
	]);
	const unavailable = await WsHarness.connect(unavailableRoom, unavailableThread);
	await unavailable.waitFor((frame) => frame.type === "ready", "unavailable ready");
	const profilePath = path.join(productAppRoot, "openai-compatible-ai-profile.json");
	const profileText = fs.readFileSync(profilePath, "utf8");
	const profile = JSON.parse(profileText);
	profile.maintenanceModel = "missing-synthetic-model";
	fs.writeFileSync(profilePath, JSON.stringify(profile));
	const unavailableBefore = gatewayRequests.length;
	unavailable.send({ type: "prompt", text: "Answer without a suggestion model" });
	await unavailable.waitFor((frame) => frame.type === "event" && frame.event?.type === "agent_end", "unavailable answer end");
	fs.writeFileSync(profilePath, profileText);
	await new Promise((resolve) => setTimeout(resolve, 250));
	assert(!gatewayRequests.slice(unavailableBefore).some((entry) => entry.suggestion), "an unavailable Memorize model causes no fallback call");

	const historyRoom = await createRoom("Suggestion History Room");
	const historyThread = "suggestion_history";
	await putThread(historyRoom, historyThread, []);
	const historySocket = await WsHarness.connect(historyRoom, historyThread);
	await historySocket.waitFor((frame) => frame.type === "ready", "history ready");
	const transcript: any[] = [];
	let historyFrom = 0;
	let lastHistoryRequest: (typeof gatewayRequests)[number] | undefined;
	for (let index = 1; index <= 4; index++) {
		const question = `History question ${index}`;
		const requestStart = gatewayRequests.length;
		historySocket.send({ type: "prompt", text: question });
		const historyComplete = await historySocket.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", `history completion ${index}`, historyFrom);
		historyFrom = (await historySocket.waitFor((frame) => frame.type === "suggestions", `history result ${index}`, historyComplete)) + 1;
		lastHistoryRequest = gatewayRequests.slice(requestStart).find((entry) => entry.suggestion);
		transcript.push({ kind: "user", id: `history-u-${index}`, text: question }, { kind: "assistant", id: `history-a-${index}`, text: "Quick answer." });
		await putThread(historyRoom, historyThread, transcript);
	}
	const historyContext = JSON.stringify(lastHistoryRequest?.request?.messages);
	assert(!historyContext.includes("History question 1") && [2, 3, 4].every((index) => historyContext.includes(`History question ${index}`)), "the model receives only the last three provably completed exchanges");

	const unknownRoom = await createRoom("Suggestion Unknown History Room");
	const unknownThread = "suggestion_unknown_history";
	await putThread(unknownRoom, unknownThread, [
		{ kind: "user", id: "unknown-user", text: "An unverified historical question" },
		{ kind: "assistant", id: "unknown-answer", text: "An unverified historical fragment" },
	]);
	const unknown = await WsHarness.connect(unknownRoom, unknownThread);
	await unknown.waitFor((frame) => frame.type === "ready", "unknown history ready");
	const unknownBefore = gatewayRequests.length;
	unknown.send({ type: "prompt", text: "A new verified question" });
	const unknownComplete = await unknown.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "unknown history completion");
	await unknown.waitFor((frame) => frame.type === "suggestions", "unknown history result", unknownComplete);
	const unknownContext = JSON.stringify(gatewayRequests.slice(unknownBefore).find((entry) => entry.suggestion)?.request?.messages);
	assert(unknownContext.includes("A new verified question") && !unknownContext.includes("An unverified historical"), "unknown restored pairs are omitted fail-closed");

	const customRoom = await createRoom("Suggestion Custom Provider Room");
	const customThread = "suggestion_custom";
	await putThread(customRoom, customThread, []);
	const picked = await requestJson(`/api/persistent-agents/${customRoom}/models`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversation: { provider: "synthetic-custom", model: "custom-chat" } }) });
	assert(picked.status === 200, "custom conversation model is selected");
	const custom = await WsHarness.connect(customRoom, customThread, { modelProvider: "synthetic-custom", model: "custom-chat" });
	await custom.waitFor((frame) => frame.type === "ready", "custom provider ready");
	const customBefore = gatewayRequests.length;
	custom.send({ type: "prompt", text: "A custom provider question" });
	const customComplete = await custom.waitFor((frame) => frame.type === "answer_lifecycle" && frame.phase === "complete", "custom provider completion");
	await custom.waitFor((frame) => frame.type === "suggestions", "custom provider suggestions", customComplete);
	assert(gatewayRequests.slice(customBefore).find((entry) => entry.suggestion)?.model === "custom-suggest", "custom provider uses its own Memorize model");
} catch (error) {
	reportDetachedFailure(error);
} finally {
	await stopDetachedServer();
}
