import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { fileURLToPath } from "node:url";

const target = new URL("../src/room-socket.ts", import.meta.url).href;
const recorder = new URL("./suggestions-observation-recorder.ts", import.meta.url).href;
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const anchors = [
 ['if(!leader||(detachedFromClient?!cookingTurnSink:socket.readyState!==socket.OPEN)||persistentRoomLiveSessions.get(persistentAgentIdForSession)?.connectionId!==leader)return;sendToWatcher({type:"answer_lifecycle",roomId:persistentAgentIdForSession,threadId:persistentConversationId,phase,...answerId?{answerId}:{}})', 'sendToWatcher(', '__t24record({kind:"emission",type:"answer_lifecycle",roomId:persistentAgentIdForSession,threadId:persistentConversationId,phase,...answerId?{answerId}:{}});'],
 ['}catch{}sink(JSON.stringify({type:"suggestions",roomId:persistentAgentIdForSession,threadId:persistentConversationId,answerId,items}))', 'sink(', '__t24record({kind:"emission",type:"suggestions",roomId:persistentAgentIdForSession,threadId:persistentConversationId,answerId});'],
 ['if(taken){const author=authorOfPerson(taken.who);activePersistentWebTurn.answerId=taken.answerId;activePersistentWebTurn.suggestionVersion=taken.suggestionVersion;', 'activePersistentWebTurn.suggestionVersion=', '__t24record({kind:"steer-taken",roomId:persistentAgentIdForSession,threadId:persistentConversationId,turnId:activePersistentWebTurn.turnId,steerId:taken.id,answerId:activePersistentWebTurn.answerId});'],
 ['const asker=from&&!fromSchedule?askerOf(from):void 0;activePersistentWebTurn={turnId:persistentTurnId,answerId:startedTurn.answerId,suggestionVersion:incomingSuggestionVersion,suggestionPrompt,suggestionAnswer:"",stopLimit,promptSettled:false,...typeof startedTurn.startedAt==="number"?{startedAt:startedTurn.startedAt}:{},...asker?{asker}:{}};sendAnswerLifecycle("invalidate");', 'sendAnswerLifecycle(', '__t24record({kind:"turn",roomId:persistentAgentIdForSession,threadId:persistentConversationId,turnId:activePersistentWebTurn.turnId,answerId:activePersistentWebTurn.answerId});'],
] as const;
function instrument(source: string): string {
 assert.ok(!source.includes("__t24record"), "pre-existing instrumentation");
 let previous = -1;
 const insertions: Array<{ at: number; text: string }> = [];
 for (const [context, insertionPoint, text] of anchors) {
  const at = source.indexOf(context);
  assert.ok(at > previous && at === source.lastIndexOf(context), "missing, duplicated or reordered structural anchor");
  previous = at;
  insertions.push({ at: at + context.indexOf(insertionPoint), text });
 }
 const unique = (text: string) => {
  const at = source.indexOf(text);
  assert.ok(at >= 0 && at === source.lastIndexOf(text), "missing or duplicated function context");
  return at;
 };
 const lifecycleStart = unique('const sendAnswerLifecycle=__name((phase,answerId)=>{');
 const lifecycleEnd = unique('},"sendAnswerLifecycle");const cancelSuggestions=');
 const suggestionStart = unique('const generateSuggestions=__name((answerId,provider,prompt,answer)=>{');
 const suggestionGuard = unique('if(controller.signal.aborted||suggestionRuns.get(key)?.answerId!==answerId||persistentRoomLiveSessions.get(persistentAgentIdForSession)?.connectionId!==leader||!sink){outcome=controller.signal.aborted?"cancelled":"stale";return}');
 const suggestionEnd = unique('}).catch(error=>{callMs=duration(performance.now()-callStarted);');
 assert.ok(lifecycleStart < insertions[0]!.at && insertions[0]!.at < lifecycleEnd, "lifecycle anchor is inside its guarded function");
 assert.ok(suggestionStart < suggestionGuard && suggestionGuard < insertions[1]!.at && insertions[1]!.at < suggestionEnd, "suggestion anchor follows the delivery guard");
 const header = `import {record as __t24record} from ${JSON.stringify(recorder)};`;
 let modified = source;
 for (const insertion of insertions.reverse()) modified = modified.slice(0, insertion.at) + insertion.text + modified.slice(insertion.at);
 modified = header + modified;
 let restored = modified.slice(header.length);
 for (const { text } of insertions) {
  assert.equal(restored.split(text).length, 2);
  restored = restored.replace(text, "");
 }
 assert.equal(restored, source, "insertion reversal preserves the delegated source");
 return modified;
}
export function installObservationLoader() {
 assert.equal(digest(readFileSync(fileURLToPath(target))), "870a11ce4083dc0e326c8b482a6ea818eef5af4063a1a31cea97a25ad0c264e6");
 let count = 0;
 let allLoads = 0;
 let targetResolutions = 0;
 assert.equal(import.meta.resolve("../src/room-socket.ts"), target);
 const register = (nodeModule as any).registerHooks;
 assert.equal(typeof register, "function");
 const hook = register({
  resolve(specifier: string, context: any, next: (specifier: string, context: unknown) => any) {
   const result = next(specifier, context);
   if (context.parentURL === new URL("../src/index.ts", import.meta.url).href && specifier === "./room-socket.js") {
    assert.equal(result.url, target, "normal index resolution reaches the canonical target");
    targetResolutions++;
   }
   return result;
  },
  load(url: string, context: unknown, next: (url: string, context: unknown) => any) {
  allLoads++;
  const result = next(url, context);
  if (url !== target) return result;
  assert.equal(++count, 1, "target loaded exactly once");
  assert.equal(result.format, "module");
  assert.equal(typeof result.source, "string");
  const source = result.source as string;
  const pieces = source.split("//# sourceMappingURL=data:application/json;base64,");
  assert.equal(pieces.length, 2, "expected one tsx source map");
  const map = JSON.parse(Buffer.from(pieces[1]!.trim(), "base64").toString());
  assert.deepEqual(map.sources, [fileURLToPath(target)]);
  map.sources = ["<room-socket.ts>"];
  assert.equal(digest(JSON.stringify(map)), "d83c04ecb6af0dfc5419657faf7066f54c43fa773991cc8e6caf67cffae93d2a", "tsx source map changed");
  assert.equal(digest(pieces[0]! + JSON.stringify(map)), "ceb8a2afa0526ad519dcca4153a45980aac52d155ae1739b362cd0f83ee835a7", "tsx baseline changed");
  assert.throws(() => instrument(source.replace(anchors[0][0], "")));
  assert.throws(() => instrument(source + anchors[0][0]));
  assert.throws(() => instrument(source.replace('const generateSuggestions=__name((answerId,provider,prompt,answer)=>{', '')));
  return { ...result, source: instrument(source) };
 }});
 return {
  verify: () => { assert.equal(count, 1, "loader intercepted canonical target once"); assert.ok(allLoads > 1, "loader observed delegated loads"); assert.equal(targetResolutions, 1, "index resolves the canonical target once"); },
  close: async () => {
   hook.deregister();
   const after = allLoads;
   const probe = "data:text/javascript,export default 24";
   await import(probe);
   assert.equal(allLoads, after, "loader deregistered");
  },
 };
}
