# T87 Linux gate review, round 3

Verdict: pass
Reviewed commit: aaa91e03a23f3b70495f293fe3a68db4b2bc478c
Reviewed base: upstream v0.16.2 b898e851813b4da0211e6a049e9537160391091f
Functional verdict: pass for the exercised Linux flows; native acceptance remains unmeasured.
Raw Linux gate: **fail**, exit 1, 523/526; no exception or waiver applied.

What this change does: It brings the PR 87 workspace tree and file previews onto v0.16.2 with the current room fence and guarded reads. The later Linux repairs adjust four stylesheets and the Room Edit smoke fixture while retaining command approval.

Ponytail: Reviewed the target-relative contribution and its connected route, fence, parser, browser and repair paths at the expected single-user local-room scale. No new functional defect was established in the exercised flows. This review does not independently establish every unexercised parser, platform, race or load behavior; prior independent functional PASS `814db83d550198cf072816e577b40cf45efb8f6b` and level-2 conformance PASS `b0e5eda69bd1316c9292ad94152b5fe4c0309bc5` are supporting evidence, not new native results.

## Scope and setup

The fork implementation branch was fetched and independently confirmed at the exact reviewed SHA. The pinned upstream target is an ancestor; original PR head is `5fcffe1036b2d6f867d6583b29822c4985d36fba`. The target-relative diff has 80 paths: 78 product/test paths and the two fork reports. Excluding those reports, the reviewed tree matches replay tree `929ae657fae9840238a55de03c151f5962e94a8b` (`git diff --quiet` exit 0). The explicit dispatch makes this target, rather than fork-main history, the comparison and prohibits a fork-main merge. No upstream or main refs were changed.

The fresh checkout had no UI build output or dependencies. `EXXETA_SKIP_BROWSER_INSTALL=1 npm ci` exited 0 with normal lifecycle scripts and the existing adapter patch. Node was v22.23.4, npm 10.9.9, Playwright 1.60.0 and installed Chromium revision 1223 was Chrome for Testing 148.0.7778.96. The prior baseline recorded revision 1248 and Chrome 156, so browser equality is not established. The normal build produced `apps/web-ui/dist/index.html` and `assets/pptx-frame-entry-D1wTNcDq.js`. The target lacks factory files: local untracked links to the same-project hooks and tools and controller configuration supplied `.githooks` and the exxperts project-aware `~/controller-exxperts/gate.mjs`; hooks were armed. The unchanged full-gate wrapper uses `GATE_SLOTS=1` and the host `flock`. All gate commands included `GATE_TASK=T87-LINUX-GATE`, `GATE_WORKER=t87-linux-gate-test3`, `GATE_ROLE=Tester`, `GATE_AGENT=codex`, `GATE_MODEL=gpt-6.1-terra`, and `GATE_DISPATCH=ctx_703da2e0cb5d`. An initial detached launch ended with an empty log before a gate process or result was observed; the subsequently retained foreground session executed the one full gate and captured its true exit.

## Spec and repair checks

| Requirement | Evidence | Result and limit |
| --- | --- | --- |
| Existing grants, room identity, fence and bounded reads | `room-settings-routes.ts`, `persistent-room-workspace-tools.ts`, RoomBox binding and preview workers; public default, parity, box, shared and race smokes passed. Target `room-files.ts`, workspace policy and folder-offer are unchanged. | Pass on exercised Linux and simulated paths; same-path replacement between operations follows the recorded grant-parity decision. |
| Formats, browser and parsing | Real local XLSX app-to-route-to-worker and shared-app, shared PPTX frame, component, snapshot and revoked-grant smokes passed. | Pass for exercised Linux Chromium flows; native boxed browser acceptance unmeasured. |
| Local open authorization and fail-closed association | Local-context, fake-dispatch handoff and refusal smokes passed; remote policy classifies open as local. No actual external program launched by these checks. | Pass for simulated and Linux checks; native Mac/Windows actual handoff unmeasured. |
| POSIX colon names and stylesheet order | `workspace-grant-parity-api-smoke.ts`, `workspace-files-client-smoke.ts`, browser integration and unchanged `buttons-look-ui-smoke.ts` passed. The API smoke checks the invented colon file and directory, parent listing, preview and directory expansion, and existing URI refusals. | Pass on Linux. |
| Linux repairs since `a3ad7b91c9573efe0d3b7e9e22c6f6c5bcfe89bd` | `31-viewer.css` shifts the simulated Mac viewer glyph; `41-room-model.css` wraps reason text; `48-settings-look-skills.css` widens busy slots; `49-settings-look-skill-pages.css` corrects inline line boxes. The corresponding five unchanged layout smokes passed in the full run. | Pass on Linux Chromium; simulated platform layouts are not native acceptance. |
| Room Edit fixture and approval | Its entire diff is one selector change from `.messages` and Allow/Yes/Approve to `.messages, .ask-panel` and the additional Run once button; assertions are unchanged. `room-edit-last-message-smoke.ts` passed and the fixture answers the existing approval panel. | Pass; no product approval or authorization change. |
| Architecture and data boundary | Four reviewed routes, internal file/box seams and approved dependencies are consistent with the prior level-2 conformance; existing folder policy and tool authorization remain in use. Tests use synthetic homes, fake dispatchers and invented data. | No new defect established. No real external account or model was used. |

## Linux gate and reruns

On the exact SHA, `~/controller-exxperts/full-gate.sh bash -c 'npm run build && npm run smokes'` exited 1 after a successful build: **523/526**. Runner log: `/tmp/t87-review3-gate.log`. Each failure was rerun exactly once, serially on the same SHA under the unchanged attributed gate and lock using `bash -c 'npm run smokes -- --jobs 1 <filename>'`:

| Smoke | Full run | Isolated rerun | Observation |
| --- | --- | --- | --- |
| `ask-panel-ui-smoke.ts` | Exit 1, 30-second wait for awake primary button at line 905 timed out. | Exit 0, 1/1, 195.5 s. | Original timeout remains part of the failed gate; cause not established. |
| `remote-settings-readonly-smoke.ts` | Exit 1, 10-second wait for connector status text at line 183 timed out. | Exit 0, 1/1, 12.2 s. | Original timeout remains part of the failed gate; cause not established. |
| `container-forward-smoke.ts` | Exit 1, byte echo was `""` at line 256. | Exit 1, same empty echo. | The one non-loopback listener address had `acceptsPeer` false. The peer and address checks before the echo ran; remaining listener checks and subsequent native server checks did not. |

The prior candidate and clean v0.16.2 comparison both failed Container-Forward with the same empty echo; this matching symptom does not by itself prove causation. An ordinary synthetic 127.0.0.2-to-127.0.0.1 echo independently returned `synthetic echo` unchanged without modifying networking or peer rules. A complete Container-Forward result needs an accepted non-loopback peer in an approved environment. No native-server test was separately forced.

The normal runner reported internal skipped portions in `persistent-room-localfiles-secret-floor-smoke.ts`, `room-asks-smoke.ts`, and `room-box-stop-forced-end-smoke.ts`; it also reported other-system-only portions in `artifact-export-smoke.ts`, `folder-pane-smoke.ts`, `full-access-skills-folder-smoke.ts`, `persistent-room-localfiles-secret-floor-smoke.ts`, `room-box-closed-places-smoke.ts`, `room-files-routes-smoke.ts`, `room-protection-marks-ui-smoke.ts`, and `server-touch-tripwire-smoke.ts`. Those portions are unmeasured, not passes. No Docker, native Mac/Windows or Electron gate was run.

## Findings

No functional defect was established in the exercised contribution. The functional verdict does not override the failed raw gate or decide acceptance of its environment-dependent failure.

## Debt candidates

| Category | Severity | Where | Proposal |
| --- | --- | --- | --- |
| tests | medium | Full gate browser timeouts | Investigate the two full-run-only timeouts while retaining their failed original results. |
| tests | medium | Container-Forward | Run the remaining existing smoke in an approved environment with an accepted non-loopback peer; keep the present gate failure visible. |
| tests | medium | Native platforms | Complete the actual Mac RoomBox browser and Windows folder-wait and handoff acceptance on their respective systems. |
| load | medium | `apps/web-ui/src/components/WorkspaceSpreadsheetPreview.tsx` | Bound rendered rows and columns for large sparse sheets, as identified by the earlier independent review. |
| security | medium | ExcelJS dependency closure | Track and resolve the previously recorded upstream uuid advisory through the dependency process. |
