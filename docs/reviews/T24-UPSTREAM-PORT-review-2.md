# T24 upstream port review, round 2

Verdict: pass
Functional verdict: pass for the exercised T24 flows; no functional defect established under the functional-only rule.
Full Linux gate verdict: **fail**, build passed, smokes 492/500, exit 1. This result is binding and is not waived by the functional verdict, isolated passes, or any later combined-branch policy.
Reviewed commit: 44dac6a93aeb09abdefa5106b169403ad42187b1
Reviewed tree: fc1579497909511c21290730e18c7691e9a8729b
Report commit: the signed-off commit containing this file, whose parent is the reviewed commit.
Architecture impact: level 3, accepted server-owned producer and correlated live delivery; independent post-build conformance remains outstanding.
Ponytail: reviewed the target-relative port, rework and connected producer, composer, fixture and lifecycle paths for a local single-user application with shared-room ownership. Findings and concrete limits follow.

## Scope and setup

The fork branch tip was exactly the reviewed SHA. The exact v0.16.2 target `b898e851813b4da0211e6a049e9537160391091f` is an ancestor. The task's explicit pinned-target instructions override the generic fork-main merge and issue lookup. No main, #23, #87, review branch or combined trial was merged. The target-relative diff contains 59 paths, all under `apps/`; the rework from `66500e02899f3de25b83e520b470b3f8956432d6` changes 12 test or inventory paths and no product source. `git diff --check` passed. I read the Controller spec, rework, accepted Level-3 spec review `a4d8ab38bc05549a6fda58e3514b3d4dc7dba3c9`, R1 report `2152b5e536685bd09ee76beadf25b8aea0110642`, ADR-0009 and integrated source specifications, developer and independent pin evidence, R1 and rework logs and the later pages audit. The developer path-by-path mapping is context, not a substitute for these checks.

A fresh independent clone at the exact commit and tree ran normal `npm ci` with lifecycle scripts, including the MCP patch; exit 0. Postinstall invoked its Chromium installer and reported fetching, with no download output. Playwright's installed executable existed and reported Chrome for Testing 148.0.7778.96, Chromium revision 1223. Node was v22.23.4 and npm 10.9.9. The same-project `.githooks`, `tools` and `factory.config.json` were untracked links. **Setup exception:** I explicitly set `core.hooksPath=.githooks` in the temporary clone to arm the normal hooks, although the repository forbids changing that setting. No hook was bypassed; this procedural mistake needs Controller disposition. The original workspace's pre-existing lockfile modification was untouched. Tests used invented data and fake providers. No real provider, account, data, Docker, native Electron/Mac/Windows gate or security attack was used.

All gates used `GATE_TASK=T24-UPSTREAM-PORT`, `GATE_WORKER=t24-upstream-port-test2`, `GATE_ROLE=Tester`, `GATE_AGENT=codex`, `GATE_MODEL=gpt-6.1-terra`, `GATE_DISPATCH=ctx_fc1d1349507e` and the unchanged `~/controller-exxperts/full-gate.sh` host lock. Raw logs, exit codes, failed child outputs, tested-byte hashes and dispatch-filtered journal: `/home/developer/controller-exxperts/evidence/t24-upstream-port/tester-ctx-fc1d1349/`. The initial detached nohup launch was killed before a gate process started and produced an empty log and no exit; the one actual full gate ran in a persistent command session. Passing smoke child output is suppressed by the runner, so its pass lines and assertions in the tested source establish which cases completed; individual frame transcripts are not retained by this full run.

## Spec and evidence checklist

| Requirement | Code and evidence | Result |
| --- | --- | --- |
| Eligible leading answer, same-provider Memorize model, bounded text, tools excluded, validation, cancellation and accounting | `room-socket.ts`, worker runtime; `suggestions-producer-smoke.ts`, `cache-write-cost-smoke.ts` | Both passed in full gate. Repeated identical prompts remain the edge-case debt below. |
| Real producer to real composer, matching current answer, keyboard, mention/IME and hint precedence, stale handling | `App.tsx`, `in-room-chat.tsx`, producer, consumer and integration smokes | Passed in full gate. The old real request is aborted before release; separate injected old-ID rejection does not prove delivery of an aborted response. React renders suggestion strings as text. |
| Ownership/adoption, multipart retry, queue IDs, scheduler without leader, failures, Stop, switch, reconnect, no replay | lifecycle integration and observation smokes | Both passed in full gate within their observed windows. No universal absence of traffic is claimed. |
| Exact observation pins and controls | `room-socket.ts`, observation loader, recorder, child and smoke | Source SHA-256 `a199a972fa277fd02b96f102f99ede6159839b00dd8248560ff337d197c31892`, loader `d836b987469f71ba013ffd6a6cbfc5f445dd72116d7cc1a604f45e5ad5551384`, match independently approved snapshots. The actual passing observation smoke validates normalized transform `2e848a51e98a84e50eb3c9107055483a37f901ba430c6a139f459baa608771be`, anchors, reversal, positive controls, canonical one-load, deregistration, recorder failure controls and cleanup. Dependent file hashes are recorded in `hashes.txt`; the detached fixture hash is `9121edc85d101f4a97ade2d20a4e57074700c544fde82ea9359a20fd10a209e6`. The bind-failure control establishes process/OS cleanup, not execution of a child `finally`. |
| Attempt versus receipt | observation lifecycle matrix | Instrumentation records emission and write attempts before socket dispatch; separately observed browser `framereceived` establishes receipt for the exercised correlated frames. Neither an attempt nor absence in an observed window proves universal delivery or absence. |
| Option B lab and Wallet | `thinking-levels-sweep-smoke.ts`, `cache-write-cost-smoke.ts`, ordinary producer smoke | Passed in full gate, including original 15 rows, retry, timeout, tool cost, budget and proxy controls; the lab compares fake receipts with recorder requests and checks no lab suggestion request, frame or usage. Normal generation and distinct chat/suggestion Wallet/export rows also passed. Recorder coverage is limited to configured transports/hosts; totals are observed, not a complete bill, and no same-user exclusivity is claimed. |
| Rework classification and target assertions | request, usage, frame and session fixture diffs and the gate below | The original chat samples, transfer/sender checks, original desktop frames, worker cleanup separation, Stop and Wallet checks are exercised by their passing full smokes. The away-limit no-new-call checks have the specific suggestion-call gap below. |
| Level and scope | accepted ADR and architecture spec; target-relative product and fixture diff | Level 3 remains appropriate; no added dependency or route identified. Independent conformance is separate. |

## Binding gate and preservation findings

1. **Full gate remains red.** Eight files failed the exact full run; seven repeated alone. See the per-file table and raw child logs. The seven repeat symptoms match prior v0.16.2 observations, but the earlier comparison used Chromium 1248 and had a project-attribution gap. Matching symptoms do not prove a common cause. Same-setup baseline comparisons are warranted for these seven before any later combined-trial exception is considered; this report authorizes no exception. `settings-look-ai-setup-ui` passed alone, but the parallel failure is retained.
2. **Two no-new-call assertions no longer observe all calls.** In `apps/web-server/scripts/persistent-room-away-limits-smoke.ts:155` and `:417`, the test snapshots `chatRequests()` and at `:162` and `:428` asserts no new chat calls on reopening or returning. A suggestion request during either interval would not fail those checks. The full smoke passes its original chat and later retry/reconnect cases, but it does not prove the original broader no-model-call expectation for those intervals. Preserve a separate suggestion-request observation or otherwise prove no unintended new suggestion request while retaining the chat assertion. A test that injects a suggestion request in each window should fail the restored check. This is a binding assertion-preservation gap, not an established product defect or functional-only failure.
3. **Focused Stop selection is timing-sensitive and remains open.** The candidate's complete `team-room-pages` smoke passed 277.0s, including the original transfer checks and later rows. A separate candidate `TEAM_ROOM_ONLY=transfer` run passed 44.0s. A separate `TEAM_ROOM_ONLY="a new answer after B's Stop"` run exhausted Node heap at 93s, exit 1; its Stop/queued completion was not reached in that selection. The previous rework's complete pages runs also exhausted heap after delete-while-answering, while R1 reached that Stop row and instead failed the two transfer assertions. These are different observations. Independently, exact v0.16.2 (`b898e851`, tree `cfbd5b270c55619183277fc4b0dad830f09f61e0`) passed a fresh build and the identical focused Stop selection exhausted heap at 95s, exit 1. Both focused runs used Node 22.23.4, the same lockfile SHA-256 `35f1fad23bebb039e4f67a2cbd1ccbe640a90caef74e1b4d368e2950669f4162`, installed Chromium and host lock. Baseline `npm ci` used `EXXETA_SKIP_BROWSER_INSTALL=1` while candidate postinstall invoked the installer; both used the installed browser. The pages entry blob is identical, but the session and fake harness differ in the candidate. No baseline traffic instrumentation was run. The matching symptom does not establish common mechanism, universal baseline failure or a functional regression; the successful complete candidate run is contrary evidence. No later pages row is claimed reached in the failed focused selection.

## Full gate and R1 dispositions

The once-only actual full command was `GATE_TASK='T24-UPSTREAM-PORT' GATE_WORKER='t24-upstream-port-test2' GATE_ROLE='Tester' GATE_AGENT='codex' GATE_MODEL='gpt-6.1-terra' GATE_DISPATCH='ctx_fc1d1349507e' ~/controller-exxperts/full-gate.sh bash -c 'npm run build && npm run smokes'`. Build passed; 492/500 smokes passed, 9692s summed, 1616s wall, six jobs, exit 1. Each of the eight failures was rerun exactly once alone on the same SHA, with the same attribution and wrapper and `npm run smokes -- --jobs 1 <filename>`. All failures were identified from the complete log; no new failing file appeared outside R1's 22.

| R1 smoke (all names end `-smoke.ts`) | This full run | Same-commit isolated rerun or disposition |
| --- | --- | --- |
| team-room-pages | pass | Full 277.0s; focused transfer pass; focused Stop heap failure as above. |
| settings-nothing-runs-out-ui | fail | fail: 2 px overflow, 1 of 708 reads. |
| settings-look-skill-pages-ui | fail | fail: 41 vs 40 px. |
| connector-call-stop | pass | Original Stop, session-end classification, later cleanup and scheduled rows reached. |
| persistent-room-away-limits | pass | Retry rows 9–19 reached; no-suggestion-call gap above. |
| team-room-session | pass | Desktop frames, scheduler, sender and session controls reached. |
| room-edit-last-message | fail | fail: two approval-prompt timeout cases. |
| request-too-large | pass | Original size, retry and chat usage cases reached. |
| settings-look-ai-setup-ui | fail | pass alone; full failure was a chevron transform. |
| settings-look-skills-ui | fail | fail: update-list state. |
| settings-needed-field-words-ui | fail | fail: `[0,-1,-1]` movement. |
| room-topbar-ui | fail | fail: simulated Mac zoom measurement. |
| connector-ask-first | pass | Approval/result and later permission/scheduler cases reached. |
| connector-form | pass | R1 isolated pass; now full pass. |
| skills-repo-update | pass | Chat request selection and later cases reached. |
| stop-during-provider-wait | pass | Chat request counts and later Stop cases reached. |
| shell-missing-windows | pass | Tool text and later cases reached on Linux simulation, not native Windows. |
| stop-ends-shortening | pass | Original Stop request checks reached. |
| context-meter-after-failure | pass | Chat usage distinguished from suggestions and remaining checks reached. |
| conversation-model-options | pass | R1 isolated pass; now full pass. |
| restart-holders | pass | Unchanged detector and both new inventory entries exercised. |
| container-forward | fail | fail: empty loopback byte echo; later cases uncovered. |

Passing full smokes with partial skips: `persistent-room-localfiles-secret-floor`, `room-asks`, `room-box-stop-forced-end`. Portions only another system runs: `artifact-export`, `folder-pane`, `full-access-skills-folder`, `persistent-room-localfiles-secret-floor`, `room-box-closed-places`, `room-files-routes`, `room-protection-marks-ui`, `server-touch-tripwire`. Consult the complete log for each notice. Any post-failure phase of an eight-file failed run is uncovered unless its own log proves it ran. Browser-backed T24 and target smokes used local synthetic providers; neither skipped portions nor a successful earlier row are passes for unreached rows.

## Debt candidates

| Category | Severity | Where | Proposal |
| --- | --- | --- | --- |
| tests | major | `persistent-room-away-limits-smoke.ts:155` | Restore separately observed no-suggestion-call checks in the two intervals described above. |
| tests | major | Eight failed full-gate files and focused pages Stop | Diagnose and rerun unresolved cases; retain exact outcomes and compare the seven repeat cases on the same v0.16.2 setup before proposing a later-trial disposition. |
| edge-case | minor | `apps/web-server/src/room-socket.ts:2054` | Preserve the last three completed exchanges even when earlier prompt text repeats; add a fake-provider repeated-prompt case. |
| tests | minor | `apps/web-server/scripts/suggestions-observation-loader.ts` | Revalidate the pinned source, transform, anchors and controls whenever socket or compiler output changes. |
| tests | minor | Imported tests | Obtain target-specific red evidence where not independently established, without weakening existing checks. |
| tests | minor | Release documentation | Document the extra same-provider call, retention and possible cost on the later appropriate branch; source docs are excluded from this port. |

Not checked: native Mac/Windows/Electron or Docker, real services/data, security/attack cases, independent Level-3 conformance, the later combined trial, or unexecuted phases. No integration or publication of `sascha-test` is authorized by this review.
