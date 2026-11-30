# T24 upstream port review, round 1

Verdict: pass
Reviewed commit: 66500e02899f3de25b83e520b470b3f8956432d6
Reviewed tree: 99970f56219a104b947d762e86b6def8b73d0641
Review branch: agents/t24-upstream-port-review-1 (report commit is the commit containing this file)
Functional verdict: pass for the exercised T24 flows; no functional defect established under the functional-only rule.
Full Linux gate verdict: **fail**, exit 1, 478/500. This is binding: the port is not ready to integrate on this evidence, regardless of the functional verdict or isolated passes. Several target assertions did not execute successfully and cannot be claimed preserved and reachable. No combined-branch exception was applied.
Architecture impact: level 3, accepted producer and live socket delivery; independent post-build conformance is still required.
Ponytail: reviewed the full target-relative port and connected flows for a local single-user application and shared-room ownership. See the binding gate findings and debt below.

## Scope and independent setup

The remote branch tip is exactly the reviewed commit, descended from upstream v0.16.2 `b898e851813b4da0211e6a049e9537160391091f`. Its parent chain contains no merge. I compared against that target, as the dispatch explicitly overrides the generic fork-main merge and diff directions. The source delta `af213e756ad07766206bb9e90b44f2e514651cf5..0c5586f45e37e37499ca6197feaa174caee07c48` has 45 `apps/` paths; the port has exactly those 45 plus `consult-mention-smoke.ts` and `stop-always-ends-ui-smoke.ts`. There are 47 changed paths, all under `apps/`, and no source docs, factory files, dependency manifests, runtime, pi-package, binary or other tree changes. `git diff --check` passed. The source Slice 3 review `57682a23f863fda03a96115d4315914aea4bb835`, bound architecture review `a4d8ab38bc05549a6fda58e3514b3d4dc7dba3c9`, Controller spec, developer evidence and independent observation-pin review were read. The 45-path inventory and exact path-status records are in the evidence directory below.

The assigned workspace had a pre-existing modified `package-lock.json`, left untouched. A separate clean temporary worktree at the exact candidate was used and removed after this report was pushed. It had untracked links to this project's normal `/home/developer/projects/exxperts/.githooks`, `tools` and `factory.config.json`; configured `core.hooksPath=.githooks` was unchanged and the three standard hooks were executable. Node v22.23.4, npm 10.9.9, Linux, normal lifecycle `EXXETA_SKIP_BROWSER_INSTALL=1 npm ci` exit 0. The postinstall explicitly skipped the browser download; Playwright's installed Chromium `/home/developer/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome` existed. No browser sandbox override was used. Fixtures used invented data and local fake providers; no paid provider, real account, native gate or Docker gate was used.

All gates used the normal unchanged project-aware shim and `/home/developer/controller-exxperts/full-gate.sh` and its host lock. Attribution was `GATE_TASK=T24-UPSTREAM-PORT`, `GATE_WORKER=t24-upstream-port-test1`, `GATE_ROLE=Tester`, `GATE_AGENT=codex`, `GATE_MODEL=gpt-6.1-terra`, actual `GATE_DISPATCH=ctx_1b8b08cc75bf`. The journal confirms controller-exxperts, host-lock timing, this dispatch and the full gate failure. Its branch field is empty because the exact candidate was tested detached. Raw logs, all child failure logs, exit files, hashes, path lists and journal records: `/home/developer/controller-exxperts/evidence/t24-upstream-port/tester-ctx-1b8b08cc/`.

## Spec checklist

| Requirement | Code and independent evidence | Result |
| --- | --- | --- |
| Eligible leading answer, absorb model, no tools, 200 tokens, 10 seconds, bounded context, cancellation, validation and accounting | `room-socket.ts`, `persistent-agent-worker-runtime.ts`, `suggestions-producer-smoke.ts`, `cache-write-cost-smoke.ts` | Passed in full gate; repeat identical prompt history remains edge-case debt below. |
| Real producer to composer, ordering, current ID, keyboard, IME, mention and higher priority hints | `App.tsx`, `in-room-chat.tsx`, `suggestions-integration-smoke.ts`, `suggestions-consumer-smoke.ts` | Passed in full gate with fake provider and browser; strings are rendered as React text/placeholder, not HTML. |
| Owner/adoption, multipart retry, queued IDs, unled exact scheduled job, failure/Stop, switch, reconnect, no replay | `suggestions-lifecycle-integration-smoke.ts` and `suggestions-observation-smoke.ts` | Both passed in full gate. The observation run compares attempts with separate browser receipt and checks the observed windows; it does not prove universal absence of traffic. |
| Stale invalidation | `suggestions-integration-smoke.ts`, `suggestions-consumer-smoke.ts` | Passed: the real old request is aborted before release and the newer result is received; a separate injected old-ID frame is rejected. This does not claim delivery of a canceled old response. |
| Observation pins and controls | `room-socket.ts`, loader, child, recorder, detached fixture and observation smoke | Source socket SHA-256 `a199a972fa277fd02b96f102f99ede6159839b00dd8248560ff337d197c31892` and loader `d836b987469f71ba013ffd6a6cbfc5f445dd72116d7cc1a604f45e5ad5551384` match the independently approved snapshots. Dependent hashes match developer evidence; only the consumer and loader differ from source suggestion scripts. The actual harness passed its pinned normalized transform `2e848a51e98a84e50eb3c9107055483a37f901ba430c6a139f459baa608771be`, unique anchors, reversal, positive controls, canonical one-load, deregistration, bounded recorder and cleanup. Abrupt bind failure proves OS cleanup, not execution of child `finally`. |
| Option B and Wallet | `thinking-levels-sweep-smoke.ts`, `cache-write-cost-smoke.ts`, ordinary producer smoke | Passed in full gate. Lab verifies fake receipt/recorder parity through final rung, no lab suggestion request, frame or usage, partial configuration preflight and cleanup. Socket totals are not a complete bill; recorder coverage is limited to configured hosts/transports and same-user exclusivity is not established. |
| Target Consult and Stop UI controls | `consult-mention-smoke.ts`, `stop-always-ends-ui-smoke.ts` | Both passed in full gate. Source review and fixture diff support separate suggestion handling and chat-only request counts while retaining the existing target scenarios. |
| Prior assertion preservation | Source and target test comparisons; full gate and isolated reruns | **Not satisfied as evidence:** see binding gate findings. The 24 non-verbatim source-base assertion lines were independently confirmed already absent on untouched v0.16.2: model switch 2, model pick 2, away cards 5, failed message 1, send edges 5, skill exposure 9. Target evolved to persisted model picks, run cards, eventual persistence and enable/disable skills; old denial-line checks are absent on target. The Controller's `msg_e0ad1ac72c97` directs preservation of target behavior and reachable assertions, not restoration of incompatible old contracts. Literal comparison alone cannot prove reachability. |

Wallet preserves the original chat row cost and estimated-turn check and checks a distinct suggestion row plus the combined Wallet/export totals. The pointer marker rename retains exclusion of the marker. Stop UI's count now excludes suggestion requests but retains zero/one/two chat-count assertions; Consult's classifier keeps suggestion contexts from consuming held chat. These adaptations are supported by the exact diffs and passing target controls. The source consumer's mention assertion is adapted to the target's selected room label and adds hint precedence.

## Binding gate findings

1. **Target checks are no longer reachable as written.** `apps/web-server/scripts/kill-at-write-harness.ts:105` captures every provider request, while `team-room-session-smoke.ts:3128` and `:3167` inspect the last request as chat. On this port the last request can be a suggestion, which intentionally omits transfer context; both transfer assertions failed in the parallel and isolated `team-room-pages` runs. `team-room-session` also failed its recorded desktop-frame and sender checks and counted a suggestion as a second scheduled prompt. `persistent-room-away-limits-smoke.ts:406` counts suggestion requests as chat and failed before later cases; `context-meter-after-failure-smoke.ts` expects only the chat usage row and fails when the separately billed suggestion row is present. Other failed connector, Stop and request tests have similar request/session counting or otherwise need diagnosis. These are concrete failed preservation checks; they do not by themselves prove the underlying product flows are broken. Restore meaningful target checks by classifying suggestion traffic separately while retaining the original assertions, then rerun the full suite. Do not filter away actual chat calls or weaken the assertions.
2. **Restart inventory is incomplete.** `apps/web-server/src/room-socket.ts:273` and `:274` add `suggestionRuns` and `suggestionVersions`, but the target restart-holder inventory does not describe them. `restart-holders-smoke.ts` failed in both runs and identifies both names. Add the correct restart disposition to the existing inventory and rerun that smoke and the full gate. The list failure alone does not establish a restart functional defect.
3. **Full gate failed and is not waived.** Several further isolated failures remain unexplained or match prior baseline symptoms; see the table and raw child logs. No claim is made that a matching symptom proves the same cause. The 22 failed full-run files contain unexecuted later phases wherever their logs end at a thrown assertion; in particular the away-limit checks after the early retry case did not run in either execution. Full target assertion reachability is therefore unverified.

## Full gate and exact isolated reruns

The exact once-only full command was `GATE_TASK='T24-UPSTREAM-PORT' GATE_WORKER='t24-upstream-port-test1' GATE_ROLE='Tester' GATE_AGENT='codex' GATE_MODEL='gpt-6.1-terra' GATE_DISPATCH='ctx_1b8b08cc75bf' ~/controller-exxperts/full-gate.sh bash -c 'npm run build && npm run smokes'`. It ran at the reviewed SHA, build passed, smokes **478/500**, exit **1**, 1615 seconds elapsed, six at a time. The full output and each full child failure are preserved. Three passing files reported skipped portions: `persistent-room-localfiles-secret-floor-smoke.ts`, `room-asks-smoke.ts`, `room-box-stop-forced-end-smoke.ts`. Eight reported portions only another system runs: `artifact-export`, `folder-pane`, `full-access-skills-folder`, `persistent-room-localfiles-secret-floor`, `room-box-closed-places`, `room-files-routes`, `room-protection-marks-ui`, `server-touch-tripwire`. Platform-specific details are in the raw log; they are not passes for those portions.

Each failed filename was run exactly once, alone, on the same SHA with the same attributed host-lock wrapper and `npm run smokes -- --jobs 1 <filename>`. All full-run outcomes below were exit 1. Isolated logs and true exits are in `isolated-*.log` and `isolated-exits.txt`; referenced full child logs were copied too.

| Smoke file (all end `-smoke.ts`) | Isolated exit | Comparison / limit |
| --- | ---: | --- |
| team-room-pages | 1 | Two last-request transfer assertions repeated; page-connection failure passed alone. |
| settings-nothing-runs-out-ui | 1 | Same 2 px / 1 of 708 symptom as recorded v0.16.2 baseline. |
| settings-look-skill-pages-ui | 1 | Same 41 vs 40 px symptom as baseline. |
| connector-call-stop | 1 | Session-end count repeated; later checks unexecuted. |
| persistent-room-away-limits | 1 | Model-call count repeated; later checks unexecuted. |
| team-room-session | 1 | Desktop frame, scheduled request count and sender assertions repeated. |
| room-edit-last-message | 1 | Same two approval-prompt timeouts as baseline. |
| request-too-large | 1 | Extra request counted; later cases unexecuted. |
| settings-look-ai-setup-ui | 0 | Parallel-only failure; original gate stays red. |
| settings-look-skills-ui | 1 | Same update-list symptom as baseline. |
| settings-needed-field-words-ui | 1 | Same `[0,-1,-1]` movement symptom as baseline. |
| room-topbar-ui | 1 | Same simulated Mac zoom measurement symptom as baseline. |
| connector-ask-first | 1 | Approval/result check failed; later cases unexecuted. |
| connector-form | 0 | Parallel-only failure; original gate stays red. |
| skills-repo-update | 1 | First request's room-state assertion failed; subsequent logged rows still ran. |
| stop-during-provider-wait | 1 | Three provider requests instead of two; later cases unexecuted. |
| shell-missing-windows | 1 | PowerShell tool text check failed; later cases unexecuted. |
| stop-ends-shortening | 1 | Extra request counted; later cases unexecuted. |
| context-meter-after-failure | 1 | Usage-row assertions count chat plus suggestions. |
| conversation-model-options | 0 | Parallel-only missing-room failure; original gate stays red. |
| restart-holders | 1 | Both new maps missing from inventory. |
| container-forward | 1 | Same empty loopback byte echo as baseline; later cases unexecuted. |

The comparison is to `/home/developer/controller-exxperts/evidence/t87-r2-baseline/report.md`, which records individual runs on untouched v0.16.2, with the listed test blobs identical. That baseline used Chromium 1248 and had a project-attribution gap; this run used Chromium 1223 and the project-aware attributed gate, so setup equality is not claimed. Cases not identified above as baseline matches remain without a matching untouched-target observation. The full gate result is not a pass even for the three isolated passes.

Additional attributed host-lock gate at the same SHA: `npx tsc --noEmit -p apps/web-ui/tsconfig.json && npm run typecheck:scripts && npm run test:scripts`, exit 0, 100 script tests passed, no skips. The developer's earlier targeted 26/26 and historical source 386/386 are context, not this independent gate; earlier developer commits occurred before local hooks were linked, the developer initially used the wrong browser-skip variable, and target-specific red evidence did not cover every imported behavior. The developer did observe selected producer, mention and fixture red/green cases. Those limitations are not converted into independent red proof here.

## Debt candidates

| Category | Severity | Where | Proposal |
| --- | --- | --- | --- |
| tests | major | `team-room-session-smoke.ts`, `persistent-room-away-limits-smoke.ts`, `context-meter-after-failure-smoke.ts`, connector and Stop fixtures | Separate fake suggestion requests, usage and worker sessions from chat while retaining and exercising every target assertion; fix the restart inventory and rerun the whole gate. This is binding for integration even though weak or broken tests do not fail the functional-only verdict. |
| tests | minor | T24 imported tests | Obtain target-specific red evidence for each behavior that lacks it without weakening existing assertions. |
| edge-case | minor | `apps/web-server/src/room-socket.ts:2054` | Preserve the last three completed exchanges when prompt text repeats; the uniqueness filter drops repeated earlier prompts. Add a fake-provider repeated-prompt case. |
| tests | minor | `apps/web-server/scripts/suggestions-observation-loader.ts` | Revalidate exact source, transform, anchors and controls whenever the pinned socket or compiler output changes. |
| tests | minor | Release documentation | On the later combined/release branch, document the extra same-provider call, provider retention and potential cost; source documentation was deliberately excluded from this port. |

Not checked: native Mac/Windows/Electron or Docker gates, real providers/accounts/data, independent Level-3 conformance, later combined candidate, and any phases after a failed assertion. This review does not authorize integration or publication of the combined branch.
