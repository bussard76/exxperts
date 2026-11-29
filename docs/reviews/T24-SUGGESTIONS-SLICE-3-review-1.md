# T24 Suggestions Slice 3 review, round 1

Verdict: pass
Reviewed commit: 1a08f703e77b767f4796f19618a93f24b1d8f47b
Tested merge: 1595dd7dd350d6ef334495630e5947bfdeaa6ce3
Merge parents: 1a08f703e77b767f4796f19618a93f24b1d8f47b and af213e756ad07766206bb9e90b44f2e514651cf5
Merge tree: ed5ee9a26f296676359ff5c1721de5a00ff888a4
Architecture impact: accepted level 3 Suggestions producer/consumer flow; the supplement from eb9582afb033176a6028de793b9995cf156e31f3 is level 1 test-only, with no product source, dependency, export or protocol change.

## Scope and evidence

Fork origin/main was fetched and was the expected parent. The merge was conflict-free. Merge-base with the candidate is 40247f221286afe4b1195ce28dfc0d98547f6ce4; the diff is mixed, not documentation-only. Reviewed producer e8f411adf6d8e365a5b4e3b67359dcc39173121f, consumer 4b27874d19679db24d699d52dc071281e32f9ac1, and supplement input eb9582afb033176a6028de793b9995cf156e31f3 are ancestors. Slice 1's review passes 784bb268b1ce65e88469e41c27920bea5961b1aa, an ancestor of the producer successor; Slice 2's review and conformance pass 4b27874d19679db24d699d52dc071281e32f9ac1. The earlier independent evidence reviews are context, not this verdict. Sascha's 29 November bounded observation authorization and the three independent binding reviews apply; the approved stale proof has two stages.

The original worktree had an unrelated modified package-lock.json before this review. It was left untouched. The exact merge was tested in a separate clean checkout and the review branch starts at the reviewed head, not at the merge. No real provider, account, or real data was used. The browser scenarios use invented local fixtures and fake providers. No native macOS/Windows or Docker gate was run.

## Gates and setup

- `EXXETA_SKIP_BROWSER_INSTALL=1 npm ci`, normal lifecycle: exit 0; `/tmp/t24-accept-npm-ci.log` records 1,161 packages, the MCP adapter patch steps, and the intentionally skipped download. Node 22.23.4, npm 10.9.9; existing Playwright Chromium `/home/developer/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome` existed. npm reported 22 vulnerabilities (4 low, 9 moderate, 9 high) and deprecation warnings; no audit fix was run.
- The attributed full-gate wrapper ran once on the merge: `GATE_TASK='T24-SUGGESTIONS-SLICE-3' GATE_WORKER='t24-slice3-final-acceptance-test' GATE_ROLE='Tester' GATE_AGENT='codex' GATE_MODEL='gpt-6.1-terra' /home/developer/controller-exxperts/full-gate.sh bash -c 'npm run build && npm run smokes'`. Exit **0**, `/tmp/t24-accept-full.log`, `/tmp/t24-accept-full.exit`: **386/386 passed**, 3945s aggregate, 671s elapsed, six at a time. Vite warned `Some chunks are larger than 500 kB after minification`. One smoke passed with parts skipped (`persistent-room-localfiles-secret-floor-smoke.ts`); four passed with parts only another system runs (`artifact-export-smoke.ts`, `full-access-skills-folder-smoke.ts`, `persistent-room-localfiles-secret-floor-smoke.ts`, `room-files-routes-smoke.ts`). The full log preserves the exact Windows 8.3, trailing-dot and stream-name, macOS Finder, missing fd, and case-sensitive disk messages. No failed smoke needed an isolated rerun.
- Initial focused chain exit **1**, `/tmp/t24-accept-focused.log`: I started it while the UI build was still running. The startup-conflict control passed, but the browser received 404 for `/` and timed out waiting for the room card; this was an execution-order failure. It is retained here and is not treated as a successful attempt.
- After the full gate finished, the same attributed focused chain exited **0**, `/tmp/t24-accept-focused-rerun.log` and `.exit`: observation, standalone lifecycle, integrated browser, producer, consumer, UI TypeScript and script TypeScript, in that order. It establishes the browser checks below on the tested merge. Fastify emitted the FSTDEP022 router option warning in the initial run. `git diff --check` passed. An initial detached nohup launch ended without output or an exit record and provided no evidence that the wrapper started; the single recorded full gate above was then run in a supervised shell session.

## Acceptance checklist

| Case | Evidence and conclusion |
| --- | --- |
| Ordinary leading answer | Integrated real server, fake model and browser: live completion precedes matching room/thread/answer result; ghost text and Right Arrow insertion without sending pass. |
| Multipart and retry | Integrated fake 503/retry, assistant parts around a tool; no intermediate completion or suggestion, one current result and text-only context without tool result. |
| Adoption and owner | Original actual turn snapshot matches reattach turn and the browser's completion and result answer IDs; separate ordinary owner and detached-adopter positive controls match emission, server send attempt and browser receipt in order. A displaced authorized same-room socket sees neither lifecycle nor suggestion during its checked window. |
| Queue | Exact slow turn and accepted steer are correlated; suppressed and final IDs are nonempty and different, final ID matches real completion/result, with no suppressed completion/result in observed frames or attempts through the final result. |
| Scheduler | Real exact scheduled job is first deferred as room in use; that socket is closed before the unled run and no extra room connection is made until it completes. Exact job/run, target room/thread and finished marked fake request are checked; no matching lifecycle/suggestion emission or send attempt and no suggestion request in the window; later connection sees no replay. |
| Stale, reconnect and navigation | Real older server request is aborted after newer prompt/invalidation/start and before release, and newer completion/result reaches the browser. Separately the consumer test injects an old-ID frame after invalidation and after newer completion and rejects it. This is not a claim that the canceled old response was delivered to the browser. Real room and thread switches and reconnect clear suggestions; observed ready does not replay them. |
| Failed and stopped answers | Integrated browser stop and failed/empty answer observe no successful completion or suggestion call/result in the bounded window. |
| Finding 2 composer | Real three-item B acceptance selects C, clearing restores C, cycling and Shift+Tab work, C then A are consumed, and one/zero remaining use native Tab. Typing/clearing restores an unconsumed selection. |
| Producer, privacy and UI | Producer/consumer smokes cover eligible provider/model, silent errors, 10-second limit, one call, bounded plain-text context, validation, currentness and ephemeral transport. Suggestions are rendered as React text/placeholder rather than HTML; fake gateway and invented data are used. |

## Observation and preservation audit

The loader delegates canonical resolution/load, pins original room-socket SHA-256 `8b17f3af1bce525da1d26bdd9eb43bd5ec82c01464e3bb1c895d379b4cdb1ec0` (independently matched on the merge), normalized transformed digest `4852f09a0c03a74aa53f8a8c491e2aa61df5c73cc3c25469debfc55c887c30fe`, unique ordered contexts and function guards, verifies removal restores the delegated bytes, rejects altered anchors, and verifies one target load and deregistration. The four private insertions observe live turn, taken steer, lifecycle emission and suggestion emission. The only production construction sites for those frame types are the two reviewed room-socket sites; the wrapper checks the same `ws` module resolved by Fastify, forwards receiver/arguments/result/exceptions, and restores the descriptor. Emission and `ws.send` records are attempts, not proof of receipt; browser frames are separate receipt evidence. The instrumented process can perturb timing and is not an unmodified executable.

The bounded scalar recorder exercises invalid input and overflow, is cleared, and must have no failure after the scenarios. The parent holds the fake gateway and test root and supervises the child, browser and detached watchdogs. Normal cleanup closes the real app and hooks and verifies resource closure, port rebinding and root removal. The sentinel proves EADDRINUSE exit 1, no readiness or browser and reaping; abrupt process exit proves OS teardown, not that child `finally` or `app.close` ran. It does not prove all possible asynchronous startup failures.

Against the exact pre-observation baseline, all 33 lifecycle assertion lines and the fixture's existing assertion lines remain; the test-only changes preserve the ordinary no-observer fixture path and its default model and startup/cleanup behavior. The old scheduler completion search is narrowed to the exact job rather than removed. The integration smoke's earliest committed variant at 697c54b094f89eca7b70649eaf897d860d0b241a retains all 18 original assertion lines. Across existing changed scripts since the merge-base, an automated literal audit found 954 assertion lines and two non-verbatim lines: the pointer marker is renamed with identical assertion, and the Wallet total changes from one billed charge to two while separate per-row and total assertions retain the original chat-cost check. Fixture changes separate suggestion requests from existing scripted chat paths; the effort and search staged-request cases additionally identify the exact chat. The full suite exercises these paths. Literal comparison alone does not prove reachability of every existing assertion; the changed control flow was inspected with particular attention to these fixture paths.

The three developer red logs exist and show the stated original-turn, delivery and queued-turn assertion failures. Their source tree and exit codes are supplied by the developer report rather than self-identifying in the logs. The committed final files and clean test checkout match the candidate; no temporary red variant appears in that tree. The developer's final focused log reports success at the candidate; the independently run merged chain above is the evidence for this review.

## Ponytail review and findings

What this change does: it adds server-owned ephemeral prompt suggestions and a browser consumer, then tests their real lifecycle using local fake models and bounded private observation. It keeps only the leading window as recipient and preserves identity through adoption and queued turns.

No blocking functional finding was established under the functional-only review rule. The full mixed diff and connected producer, consumer and test flows were reviewed for correctness, unintended external effects, load appropriate to a local single-user application, and unnecessary complexity. The scoped instrumentation is substantial but its separate positive controls, fail-closed loader and cleanup serve the approved evidence requirements.

## Debt candidates

| Category | Severity | Where | Proposal |
| --- | --- | --- | --- |
| edge-case | minor | `apps/web-server/src/room-socket.ts:1702` | Preserve each of the last three completed exchanges when a user repeats identical prompt text: the uniqueness filter drops prior repeated prompts and can include older exchanges instead. Add a fake-provider history case with repeated prompts. |
| tests | minor | `apps/web-server/scripts/suggestions-observation-loader.ts` | Maintain the pinned transformed digest and anchors whenever room-socket or the tsx transform changes; a mismatch deliberately fails the observation run and needs renewed review. |

Not checked: native Mac/Windows, Docker, real providers/accounts/data, and delivery of a canceled old model response to the browser. The accepted staged stale proof and the explicitly bounded observation windows are described above.
