# Issue #24: Suggestions decision and specification report

Date: 2026-11-26
Historical scope: accepted decisions reconciled before the fourth architecture review; the Slice 1 developer outcome is recorded below.

## Architecture impact

Level 3: server-owned automatic post-answer model generation and correlated room-socket delivery to the composer. ADR-0009 records the architecture decision; [the spec](../specs/T24-suggestions.md) now records Sascha's accepted Q01–Q14 answers.

## Checklist

- [x] Preserve accepted ADR-0009 Option A and its original source quote.
- [x] Reconcile Q01–Q14 from `/home/developer/controller-exxperts/t24-front-answers-2026-11-26.md`, confirmed by Sascha on 2026-11-26: “Ja, so übergeben”.
- [x] Specify trigger/deduplication; existing provider Memorize model; bounded plain-text context; logging, usage and output limits; deadline/cancellation; socket fields/lifetime; JSON validation; composer precedence and keys.
- [x] Record the approved exception to a dedicated design export, fixture-gallery fake requirement, Mermaid logic flow and exact socket interface.
- [x] Preserve Q14's order: Slice 1 server; Slice 2 UI after Q07 message format is fixed; Slice 3 real producer-to-consumer integration with fake model source.
- [x] Obtain a fresh independent Architect spec review that passes before Slice 1 implementation (`T24-SUGGESTIONS-REVIEW-4-architecture-spec.md`).

## Historical decision and next step at the spec checkpoint

Q01–Q14 are no longer open. No new provider, model table, cross-room delivery or data retention behavior is introduced. The precise next step is a fresh independent Worker Architect review of the reconciled level-3 spec; do not begin implementation until it passes. Afterward, start Slice 1 test-first, and hold Slice 2 until the Slice 1 Q07 format is fixed; Slice 3 follows both.

## Files changed

- `docs/specs/T24-suggestions.md`: replaces provisional questions with accepted contracts, Mermaid flow, outside-in evidence and ordered slice dependencies.
- `docs/adr/0009-server-owned-prompt-suggestions.md`: records the 2026-11-26 answer confirmation and implementation consequences without altering ADR-0009's accepted status/date/decider.
- `docs/reports/issue-24.md`: this decision/review checklist.

At that earlier checkpoint, no product code or tests had changed. The pre-existing `package-lock.json` change remains untouched and uncommitted.

## Slice 1 developer checklist

Architecture impact: level 3, server-owned generation and existing room socket; ADR-0009 and the passing fourth architecture review authorize the specified flow.

- [x] Allocate a fresh answer ID per logical answer, preserving it across retries and detached adoption; publish ordered live invalidation and successful completion only to the leading socket, outside replay. Front clarified manual continue is a new logical answer, as recorded below.
- [x] Generate once only after a successful final answer with a leader; suppress failed, stopped, retry-intermediate and unled background answers, and cancel stale work on prompts, starts, deletion and replacement.
- [x] Select the answering provider's configured absorb model, without provider substitution; use a tool-less fake-tested call with 200 output tokens and a 10-second deadline.
- [x] Supply at most three completed text-only exchanges within 4,000 string units, excluding other content; account usage as suggestions and do not log content or persist results.
- [x] Parse a JSON array into at most three trimmed, single-line, 200-character unique nonempty strings; handle invalid responses silently (`suggestions-producer-smoke.ts`: normalized, bounded and invalid JSON cases).
- [x] Send exactly the Q07 payload to the same leading connection only after its live completion, while current; verify displaced owners, adoption, cancellation and no replay.
- [x] Run targeted typechecks, affected suites and relevant browser specs through the attributed gate; merge current main and rerun affected suites.
- [x] Complete item-by-item self-review, record tests, assumptions and debt, and push the branch.

Slice 2 UI and Slice 3 producer-to-consumer integration are excluded from this task. The pre-existing package-lock modification remains untouched.

## Historical developer checkpoint: context blocker (resolved 2026-11-27)

- Passing spec review: `T24-SUGGESTIONS-REVIEW-4-architecture-spec.md` at `62aed38`; Slice 1 remains incomplete.
- Added `apps/web-server/scripts/suggestions-producer-smoke.ts`: a fake-gateway, real-socket test for ordered invalidation and completion. It is intentionally red: the server sends no `answer_lifecycle` frame yet. No existing assertions were changed.
- `EXXETA_SKIP_BROWSER_INSTALL=1 npm ci` and the runtime package build passed. The first smoke attempt could not start before the runtime build; the second reached the server and failed waiting for the missing invalidation. The commit hook ran `npm run typecheck:scripts` successfully; the UI typecheck and browser gates have not been run.
- Blocker: the spec requires the last three *completed* exchanges even after a resumed conversation, excludes partial or failed answers and prohibits extra persistence. Existing `ChatItem` assistant records have no success/completion status, and `clearStaleStreamingMarks` clears stale streaming marks without distinguishing successful from interrupted answers. `buildPersistentRoomRestoredLiveThreadContext` also restores an unstructured, truncated excerpt, so the model session cannot reliably recover the missing completion status or complete original text from that excerpt. An old partial answer and a successful answer can therefore have indistinguishable saved transcript records. The spec does not define a fallback for this historical ambiguity, and guessing which text may be sent would change the approved privacy/context contract. Coordinator/Architect decision needed on how to handle historical exchanges whose completion cannot be established without new persistence; no producer implementation has been started.
- Files changed in this developer task: this report and the new smoke test. Assumption: the producer/socket seam explicitly specified by the task is the agreed test seam. Debt candidates: none assessed; the pre-existing `package-lock.json` modification remains untouched. Graph: no; the task did not request it, and direct source searches identified the relevant files.

## Resumed developer work

Sascha decided on 2026-11-27 that only provably completed exchange pairs may be sent, unknown historical pairs must be omitted fail-closed even when fewer than three remain, and no storage is added. The previous historical-context blocker is resolved.

## Historical developer checkpoint: trace privacy conflict (resolved 2026-11-27)

The producer, queued-answer identity and fake-model tests are implemented but the task is not complete. The fourth review requires traces and errors never to record prompt or suggestion content. The existing opt-in `stream-trace.ts` records the first and last 12 characters of ordinary prompt and assistant text; `scripts/replay-stream-trace.ts` requires those fields to reconstruct whitespace at delta boundaries. The new `suggestions-producer-smoke.ts` check for absence of the prompt and answer in traces fails on that existing behavior. Removing those fields would change an existing diagnostic output contract and replay fidelity; the dispatch authorizes no extra contract change and requires escalation if one is needed. A Controller/Architect decision is needed on the privacy requirement and compatible trace/replay behavior before changing that contract. Suggestion frames themselves are traced by type only, and the new worker's success/error logging contains metadata only.

The fake-model socket smoke now covers normalized and invalid results, length and count limits, the 4,000-unit context limit and last three proven exchanges, exclusion of unknown restored pairs and tool results, usage accounting, distinct gateway and custom-provider Memorize models, an unavailable model, successful retry, empty and stopped answers, unled detached turns, multipart answers, queued answers, reconnect, adoption, displacement, post-completion takeover, cancellation, and the 10-second deadline. `lifecycle-worker-session-smoke.ts` checks cancellation before model startup. `prompt-overwrite-scheduled-smoke.ts` checks an unled scheduled answer makes no suggestion call or replay. The added trace-content assertion remains red; no acceptance item depending on it is claimed complete.

Checks before the red privacy assertion: UI and script typechecks passed; the attributed targeted gate passed 58/58 with `NODE_OPTIONS='--import tsx'`, including the producer, worker, steering and scheduled suites; detached-turn, reattach and quick-follow-up suites passed 57/57. The bare `npm run test:scripts` invocation with TypeScript smoke files failed to resolve their `.js` imports (54/56); loading `tsx` made the same suite pass. The reconnect browser smoke initially timed out twice because its synthetic gateway held suggestion requests containing its chat marker; adapting the fake gateway without changing assertions made the attributed browser gate pass. The room-steer fake needed the same distinction; its existing assertions then passed. A mistaken `gate --help` discovery call omitted attribution and failed immediately with ENOENT; it did not run a suite. No full root build or smokes were run. Foreign-host network-failure reruns: 0. No screenshots were captured.

Files changed so far: `apps/web-server/src/room-socket.ts`, `persistent-agent-turns.ts`, `persistent-agent-worker-runtime.ts`, `usage-log.ts`; `apps/web-server/scripts/suggestions-producer-smoke.ts`, `lifecycle-worker-session-smoke.ts`, `persistent-room-detached-turn-setup.ts`, `chat-reconnect-smoke.ts`, `room-steer-smoke.ts`, `prompt-overwrite-scheduled-smoke.ts`; `docs/developer.md` and this report. All model and room data in the tests is synthetic. The pre-existing `package-lock.json` modification remains untouched. Graph: no; six tool calls preceded the first task file edit, and direct source searches identified the relevant code. Debt candidates: trace/replay fidelity requires the decision above; no other debt was assessed. Slice 2, Slice 3, independent review/conformance, final merge and final checks remain outstanding.


## Trace decision and assertion change (2026-11-27)

Front approved suggestion-only trace privacy under Sascha's Q04: ordinary chat trace boundaries and replay stay unchanged. Suggestion trace entries carry only room ID, duration, result code and token counts; the suggestion request, response and free-text provider error are excluded. The pre-existing assertion that suggestion output is absent from the mixed trace and server logs remains unchanged. The one newly added assertion that searched the entire mixed ordinary-chat trace for `What comes` and `Quick answer` was replaced with assertions scoped to `suggestion_generation` entries: a successful call must record metadata and omit its input and result; an error call uses distinct synthetic input and provider-error markers, must record an `error` code, remain silent on the socket, and omit those markers from suggestion trace and server logs. The test also checks that ordinary prompt boundary fields remain available for replay. No global trace format or replay code changed.

A further test-first check found that a manually continued failed answer had lost its original prompt in the suggestion context. The producer now uses the original text only when the session's user message matches the saved user item; otherwise it omits that unverified pair. `suggestions-producer-smoke.ts` exercises this continuation and the fail-closed restored-history case.

## Slice 1 self-review

| Binding item | Evidence |
| --- | --- |
| Fresh answer identity before execution, retained across retry and adoption; queued identities are distinct | `suggestions-producer-smoke.ts`: retry, multipart, adoption, re-adoption and queued cases. Interactive and scheduled execution both allocate their private non-serialized identity in `beginPersistentAgentTurn`; a background identity has no external recipient, so its allocation is additionally verified by code inspection. |
| Successful answer only; no retry-intermediate, failed, stopped, empty, unled detached or unled scheduled generation | `suggestions-producer-smoke.ts`: retry, empty, stopped and unled cases; `prompt-overwrite-scheduled-smoke.ts`: scheduled no-call and no-replay assertions. |
| Same-provider configured Memorize model, including gateway and custom; unavailable model has no fallback | `suggestions-producer-smoke.ts`: gateway `suggest-model`, custom `custom-suggest` and unavailable-model cases. |
| Tool-less model call, 200 output tokens, 10-second deadline; cancellation on new prompt, start, owner loss and deletion | `suggestions-producer-smoke.ts`: request cap/tools, held deadline, superseding prompt, post-completion takeover and synthetic room deletion; `lifecycle-worker-session-smoke.ts`: pre-start cancellation. |
| Last three proven completed exchanges, 4,000 JavaScript units, oldest dropped first, unknown history omitted; no tools, attachments or other context | `suggestions-producer-smoke.ts`: history, long context, restored unknown history, multipart tool result and continuation cases. The text-only input is assembled from user and assistant text; attachment-only text is excluded by the shown-prompt/stripper boundary. |
| Usage under `suggestions`; no content in suggestion logs or traces; no suggestion persistence | `suggestions-producer-smoke.ts`: usage API, success and error trace/log checks and reconnect/no-replay. The producer keeps only active run state in memory. Ordinary chat trace behavior remains as separately approved above. |
| JSON parsing, trim, line breaks, 200-character cap, empty and duplicate removal, maximum three and invalid JSON | `suggestions-producer-smoke.ts`: normalization, bounded response and invalid JSON cases. |
| Exact Q07 result and lifecycle fields; completion before result; same live owner only; no replay or stale delivery | `suggestions-producer-smoke.ts`: exact payload, reconnect, displaced adopter, re-adoption, takeover after completion, new prompt and unled cases. |
| Existing assertions retained; fake models and invented data only; no UI slice or end-to-end consumer slice | All assertions in existing suites remain; `chat-reconnect-smoke.ts` and `room-steer-smoke.ts` fake gateways distinguish suggestion calls, and `prompt-overwrite-scheduled-smoke.ts` only adds assertions. No UI consumer was changed. |

The final merge and targeted reruns are recorded below.

## Final developer validation

Code and tests were checked at `f40c3623caa689e2ec1d140b6325715326b6f322` after fetching and merging `origin/main` (already up to date). `npx tsc --noEmit -p apps/web-ui/tsconfig.json && npm run typecheck:scripts` passed. The attributed targeted `npm run test:scripts` gates passed 58/58 for the producer, isolated worker, steering and scheduled cases, and 57/57 for detached turns, reattachment and quick follow-up; TypeScript smoke files require `NODE_OPTIONS='--import tsx'`. The final attributed `chat-reconnect-smoke.ts` browser gate passed on that same product code. After the manual-continue clarification, `origin/main` was fetched and merged again (already up to date), both typechecks passed, and the strengthened producer suite passed 55/55 at `c25aca6`.

Assumptions: the accepted producer/socket seam is the test boundary; only provably completed historical pairs are included, as directed by Sascha on 2026-11-27. Graph: no; six tool calls preceded the first task file edit and direct source searches found the touched files; no comparison was measured. No screenshots, full root build, full smokes, paid model calls or real data were used. The pre-existing `package-lock.json` modification remains untouched and uncommitted.

Debt candidate (`tests`, low): a background answer's internal non-serialized ID cannot be observed at the socket because an unled background answer sends no lifecycle frames; the scheduled no-call/no-replay test covers its observable behavior, and the shared allocation is checked by inspection. The Controller will arrange the independent Tester and level-3 conformance review; Slice 2 and Slice 3 remain separate follow-up work.


## Historical answer-identity question (resolved 2026-11-27)

The accepted spec says an answer ID stays the same across retries. Automatic retries within a running turn retain the ID and the socket smoke covers their single successful completion, but the app's manual Try again sends `continue` after the failed turn has finished and starts a fresh turn; the current producer allocates a fresh answer ID there. It is unclear whether that manually continued turn is the same logical answer for the accepted ID contract or a new logical answer. The failed ID is deliberately internal and no completion frame is published for the failed attempt, so its equality with the eventual success is not observable at the specified socket seam without a further test seam. The Controller/Architect must clarify manual-continue identity and how to verify it without expanding the approved public interface; Slice 1 remains unfinished pending that answer. The same-producer manual-continue test already proves the successful result uses the original prompt.


## Manual continue decision and verification

Front decided on 2026-11-27, implementing Sascha's Q01 and the approved identity contract: manual Try again/continue after a fully ended failed turn starts a new logical answer with a fresh private answer ID. Automatic retries inside a turn and detached adoption retain the original ID. No implementation change or new public seam, frame, persistence or diagnostic content was needed.

`suggestions-producer-smoke.ts` checks that the failed attempt produces neither a successful completion nor suggestions, and that manual continue yields exactly one live completion before its matching suggestion, with the original proven user prompt. The failed ID is deliberately unpublished, so its allocation and the fresh allocation at manual continue are verified by inspection of `beginPersistentAgentTurn` and the socket's continue path; they cannot be compared through the existing socket contract. This is the observability limit accepted by Front, not a claim of direct socket proof.

## Rework 1 (in progress)

Architecture impact: level 3, within ADR-0009 and architecture review 4; fixture changes do not add a product boundary. The existing public socket and browser smokes are the test seams. The review's functional-only verdict remains PASS; the failed regression gate is not waived. Original full evidence: `/tmp/t24-slice1-full-gate.log`; each original isolated red: `/tmp/t24-isolated-<filename>.log`.

| Smoke (`.ts`) | Original full / isolated | Rework status and original first failure |
| --- | --- | --- |
| `auto-compaction-failure-smoke` | red / red | Green: separate chat, summary and suggestion capture; `/tmp/t24-rework-auto-red.log`, `/tmp/t24-rework-auto-green.log`. The socket smoke proves both suggestions and the original chat counts, hold and cancellation checks. |
| `room-failed-message-returns-smoke` | red / red | Green: new separation assertion red in `/tmp/t24-rework-returns-red.log`, both full browser scenarios green in `/tmp/t24-rework-returns-green.log`. Captured suggestion had been selected as chat. |
| `room-failed-message-returns-away-smoke` | red / red | Green: original file-note assertion and the remaining browser scenario pass in `/tmp/t24-rework-returns-green.log`. |
| `save-ids-page-smoke` | red / red | Green: `/tmp/t24-rework-save-red.log` and `/tmp/t24-rework-save-green.log`; held chat slot stays separate. |
| `chat-follow-smoke` | red / red | Green: `/tmp/t24-rework-follow-red.log` and `/tmp/t24-rework-follow-green.log`; held chat slot stays separate. |
| `room-send-edges-smoke` | red / red | Green: `/tmp/t24-rework-send-red.log` and `/tmp/t24-rework-send-green.log`; suggestions do not consume scripted chat or consult legs. Existing diagnostic redaction matcher was rewritten equivalently for the staged secret hook; `/tmp/t24-rework-send-redaction.log` checks matching, nonmatching, empty, repeated and case-sensitive lines. |
| `model-pick-page-smoke` | red / red | Green: `/tmp/t24-rework-model-pick-red.log` and `/tmp/t24-rework-model-pick-green.log`; model calls and holds stay separate. |
| `effort-while-switching-ui-smoke` | red / red | Green: `/tmp/t24-rework-effort-red2.log` and `/tmp/t24-rework-effort-final.log`; identifies system and developer messages. |
| `room-removed-claude-model-smoke` | red / red | Green: `/tmp/t24-rework-removed-red.log` and `/tmp/t24-rework-removed-green.log`; redaction matcher equivalence `/tmp/t24-rework-redaction-equivalence.log`. |
| `prepared-thread-model-smoke` | red / red | Green: `/tmp/t24-rework-prepared-red.log` and `/tmp/t24-rework-prepared-green.log`; separate conversation and suggestion calls. |
| `conversation-switch-model-smoke` | red / red | Green: `/tmp/t24-rework-conversation-red.log` and `/tmp/t24-rework-conversation-green.log`; separate calls and hold selection. |
| `anthropic-api-key-provider-smoke` | red / red | Green: `/tmp/t24-rework-anthropic-red.log` and `/tmp/t24-rework-anthropic-final.log`; separate calls. Runtime-generated invented credentials preserve provider classification and satisfy the active secret hook. |
| `room-signed-out-reconnect-smoke` | red / red | Green: `/tmp/t24-rework-signed-out-red.log` and `/tmp/t24-rework-signed-out-green.log`; sign-in calls remain separate. |
| `thinking-levels-sweep-smoke` | red / red | Blocked pending coordinator decision: real lab recorder and sweep count suggestion calls as rung calls; separate usage and budget accounting required. |
| `persistent-room-away-steps-smoke` | red / red | Green: `/tmp/t24-rework-away-red.log` and `/tmp/t24-rework-away-final.log`; disposable generated PEM preserves protected-file scenarios. |
| `room-state-page-smoke` | red / red | Green: browser `/tmp/t24-rework-room-state-page-green.log`; shared separation proved by `room-state-message-smoke`. |
| `room-state-continuations-smoke` | red / red | Green: shared gateway separation assertion in `room-state-message-smoke`, red `/tmp/t24-rework-room-state-red.log`, green `/tmp/t24-rework-room-state-green.log`. |
| `room-state-message-smoke` | red / red | Green: shared gateway separation assertion in `room-state-message-smoke`, red `/tmp/t24-rework-room-state-red.log`, green `/tmp/t24-rework-room-state-green.log`. |
| `room-self-awareness-smoke` | red / red | Green: shared gateway separation assertion in `room-state-message-smoke`, red `/tmp/t24-rework-room-state-red.log`, green `/tmp/t24-rework-room-state-green.log`. |
| `persistent-room-pointer-recall-smoke` | red / red | Green: `/tmp/t24-rework-pointer-red.log` and `/tmp/t24-rework-pointer-final.log`; synthetic marker variable renamed without changing its value. |
| `skills-execution-exposure-smoke` | red / red | Green: `/tmp/t24-rework-skills-red.log` and `/tmp/t24-rework-skills-final.log`; suggestion returns alongside skill turn. |
| `delegate-task-smoke` | red / red | Green: `/tmp/t24-rework-delegate-red.log` and `/tmp/t24-rework-delegate-green.log`; suggestions do not count as specialists. |
| `cache-write-cost-smoke` | red / red | Green: `/tmp/t24-wallet-proof-red.log` and `/tmp/t24-wallet-green.log`; known nonzero suggestion usage is included in the Wallet and independently identified in the export. |

Wallet rework (Option B, selected by Sascha 2026-11-27): `cache-write-cost-smoke.ts` waits for the fake provider's suggestion usage, checks its known $0.105928 charge, and expects the Wallet total of $0.211856 for chat plus suggestions with zero estimated turns. The export now asserts exactly four rows and identifies live chat, suggestion, repriced chat and older chat by kind and timestamp, regardless of timestamp sort order; it checks the suggestion charge and retains the original three strict per-chat cost and pricing assertions, one-hour and five-minute rates, and 1e-9 tolerance. Relative to `fc1049aa828ebddfb1d6a89fa58fabf8611a685f`, the smoke changed these expected values and row associations, the wait and explanatory text, and replaced its hard-coded invented sign-in with a freshly generated disposable sign-in of the same OAuth shape and loopback routing. The coordinator authorized that fixture-only change after the normal secret scanner flagged the original synthetic sign-in; no production accounting or other assertion changed. The added nonzero suggestion check passed before the old Wallet assertion failed in `/tmp/t24-wallet-proof-red.log` (54/55); after updating the expectation and identifying rows, `/tmp/t24-wallet-green.log` passed 55/55; the final fixture change also passed 55/55 in `/tmp/t24-wallet-final.log`. Smoke commit `524e2b2` passed the normal commit hooks, including script typecheck. An intermediate run exposed timestamp-sorted export order and was corrected by identifying rows rather than relying on positions. UI and script typechecks passed; no browser spec covers this API-only smoke change. No full gate or main merge was run, as directed. Foreign-host network-failure reruns: zero.

Thinking Sweep hold: the original `/tmp/t24-isolated-thinking-levels-sweep-smoke.ts.log` shows a suggestion call added to the actual lab recorder's rung calls. The recorder must continue capturing every call and budget accounting must include suggestion costs. The Controller has held changes to the real recorder and sweep pending a Front decision because their interface is not authorized by the current T24 contract. The thinking sweep remains unresolved; the other 21 rows above have targeted green evidence.

The UI and scripts typechecks passed. The pre-existing `package-lock.json` change remains uncommitted. Graph: no; direct source and log searches found the first edited file after nine tool calls. No full build or full smoke gate was run; independent Tester owns those. Foreign-host network-failure reruns: zero.

## Slice 2 consumer checklist


Architecture impact: level 3 within ADR-0009 and the accepted producer/socket contract; this slice changes the existing composer consumer only.

- [x] Supply a fixture-gallery fake before implementation and red consumer coverage through the live socket and composer.
- [x] Accept suggestions only for the current room, thread and live completed answer ID; reject stale or out-of-order frames and clear on invalidation, send, navigation, disconnect and reconnect, with no replay.
- [x] Show text-only suggestions as the empty composer's placeholder beneath connection, active-answer, approval, read-only and locked hints; suppress them for the mention popup.
- [x] Tab and Shift+Tab cycle only with two or more; Right Arrow accepts without sending and consumes the selected item, selecting its cyclic successor; preserve native focus behavior otherwise.
- [x] Typing and clearing restore the selected unconsumed item; Escape hides until the next answer; ignore these keys during IME composition and preserve mention and T23 history keyboard behavior.
- [x] Expose the suggestion with aria-describedby and the required keyboard hint.
- [x] Run both typechecks, affected scripts and attributed browser gates; document red/green evidence, files, assumptions and debt in the Slice 2 report, then push.

Slice 2 self-review, test evidence and limitations are recorded in [issue-24-slice-2.md](issue-24-slice-2.md).
