# SASCHA-TEST-MARKDOWN-EDITOR-PORT-R6 review, round 1

Verdict: pass
Reviewed commit: a7addad75e5e9df063b438f2b9e4664410e209d0
Gates: **fail** (build passed; full smokes 541/544); post-gate browser and public API flows 5/5 passed.
Ponytail: reviewed the full trial diff and connected write, route, editor, navigation and image flows. No confirmed functional finding; test portability debt below. Expected load is a person editing files up to 128 KiB in a local room, not a load test.

The verdict applies Sascha's task-specific functional-only rule. It is separate from the failed full gate and does not waive that gate or authorize integration. No specified broken flow, loss of data, or effect on a real external system was demonstrated by this review.

## Spec checklist

| Requirement | Code | Evidence | Status |
| --- | --- | --- | --- |
| Approved level-3 browser-to-workspace route, checked existing Box writer, ten TipTap dependencies | `apps/web-server/src/room-settings-routes.ts:939`, `apps/web-server/src/room-box/box-files.ts:374`, `apps/web-ui/package.json` | R6 spec, accepted ADR and inventory; diff reviewed from trial base | Within stated boundary; independent Architect conformance remains required |
| GET/PUT, remote classification, bounds, encoding, policy, path and revision checks | `apps/web-server/src/room-settings-routes.ts:956`, `apps/web-server/src/remote-route-policy.ts:177` | `workspace-markdown-route-smoke.ts`, `workspace-markdown-box-route-smoke.ts`, `workspace-markdown-images-ui-smoke.ts` | Pass on exercised cases |
| Existing boxed original, checked descriptor, inode/mode, revision, refusal, bounded envelope, unknown result and legacy write | `apps/web-server/src/room-box/file-worker.mjs:287`, `apps/web-server/src/room-box/box-files.ts:374` | `workspace-markdown-box-write-smoke.ts`, `workspace-markdown-box-route-smoke.ts` | Pass on Linux fake-box cases; Mac product-route and metadata checks remain for Front; partial bytes after a started Box write are expressly accepted |
| Non-box host and shelf checked same-directory atomic replace | `apps/web-server/src/persistent-room-workspace-tools.ts:1871` | `workspace-markdown-route-smoke.ts`: stale, race, collision, host and shelf cases | Pass on exercised cases; no arbitrary outside-writer compare-and-swap claimed |
| Edit, Preview, RAW, find, tasks, no-edit bytes, save, conflict and checked Keep mine | `apps/web-ui/src/components/MarkdownEditorPane.tsx:430` | `workspace-markdown-raw-ui-smoke.ts`, `workspace-markdown-unknown-ui-smoke.ts` | Pass on exercised cases |
| Dirty close, file, room and conversation guards, in-flight saves and scoped recovery | `apps/web-ui/src/App.tsx:585` | RAW, unknown, room-guard, conversation-guard and forced-recovery browser smokes | Pass on exercised cases |
| Local images and Markdown links, untrusted content, trial previews and node_modules decision | `apps/web-ui/src/workspace-image-src.ts:4`, `apps/web-ui/src/components/MarkdownEditorPane.tsx:403` | `workspace-markdown-images-ui-smoke.ts`, `workspace-app-integration-ui-smoke.ts` | Pass on exercised cases; external images not fetched and script fixture not executed |
| Existing #87/#24 regressions and retained assertions | Existing preview and suggestions code, `apps/web-server/scripts/workspace-app-integration-ui-smoke.ts` | Full smoke log; approved browser compatibility adaptations recorded in branch report | Exercised cases passed; adaptations are Sascha's stated decisions |
| User documentation, dependency attribution and notices | `docs/developer.md`, `docs/workspace-and-bash.md`, `NOTICE`, `package-lock.json` | Diff and builder's notice evidence reviewed | Present; native/package distribution verification remains with the authorized lanes |
| Test-first and normal entry points | New public-route and browser smokes, actual `BoxFiles` producer and `file-worker.mjs` consumer | Builder's red logs show route 404, stale Box write wrongly succeeding and missing editor route response on the trial; focused green and full-run outcomes below | Demonstrated for these baseline cases, not every added assertion |
| Invented data and outward effects | Changed fixtures and route/image paths | Source and smoke inspection; isolated temporary homes and mock/fake boundaries | No real data, secrets, real model calls or outward effects identified; no Docker run |

## Findings

No confirmed functional findings under the task's verdict rule.

## Debt candidates

| Category | Severity | Where | Proposal |
| --- | --- | --- | --- |
| tests | minor | `apps/web-server/scripts/workspace-markdown-box-write-smoke.ts:63`, `apps/web-server/scripts/workspace-markdown-images-ui-smoke.ts:289`, `apps/web-server/scripts/workspace-markdown-route-smoke.ts:101` | Guard or explicitly document the six permission and mode assertions for Windows/root so the portability smoke passes, while keeping meaningful platform coverage. |

## Gate evidence

Candidate and `origin/sascha-test` were fetched and verified as `a7addad75e5e9df063b438f2b9e4664410e209d0` and `2e6680f6f0fd61e43c6da26880c8005b47059012`; the latter is the candidate's ancestor. The task supersedes merging `origin/main`, so no main merge was performed. The diff against that trial baseline is mixed, with code, tests, manifests, notices and documentation. A clean separate checkout was installed with `EXXETA_SKIP_BROWSER_INSTALL=1 npm ci`, and the required attributed `full-gate.sh bash -c 'npm run build && npm run smokes'` ran against the candidate. The initial detached launch exited without output or a running gate; the recorded run was then started under a persistent session. The build passed; the suite completed 541/544 in 1665 seconds wall time, exit 1. Three smokes had non-platform skips, and eight reported cases for other platforms. Complete log: `/tmp/sascha-md-r6-review-gate.log`.

| Failed smoke in full parallel run | Original outcome | One isolated rerun, same commit |
| --- | --- | --- |
| `settings-look-ai-setup-ui-smoke.ts` | Fail: dark provider-row pressed and hover colors matched | Pass, 1/1; `/tmp/sascha-md-r6-isolated-settings.log` |
| `portability-lint-smoke.ts` | Fail: six new test lines flagged for Windows/root permissions and mode assumptions | Fail, same six lines; `/tmp/sascha-md-r6-isolated-portability.log` |
| `container-forward-smoke.ts` | Fail: loopback forwarded bytes were empty | Fail, same assertion; `/tmp/sascha-md-r6-isolated-container.log` |

The container-forward test and implementation are unchanged in this diff; its cause and baseline status were not established. Its failure is retained as an unresolved gate failure, not attributed to this editor without evidence. The AI setup appearance assertion is also outside the changed feature; its isolated pass does not erase the parallel failure.

After the full gate and isolated reruns, the attributed post-gate command ran the actual browser and public-route smokes with invented fixtures: `workspace-app-integration-ui-smoke.ts`, `workspace-markdown-box-route-smoke.ts`, `workspace-markdown-images-ui-smoke.ts`, `workspace-markdown-raw-ui-smoke.ts`, and `workspace-markdown-route-smoke.ts`: **5/5 passed**, `/tmp/sascha-md-r6-flows.log`. The full suite also passed checked Box producer/consumer, unknown-outcome, forced recovery, room and conversation guards, and suggestions lifecycle smokes. These tests are evidence for their exercised cases, not proof of every possible race or platform.

The original worker worktree's unrelated modified `package-lock.json` was preserved and was not reviewed as an implementation edit. No native, packaged or Docker gate was run; Mac final metadata and real product-route verification remain for Front. No load or deep security audit was performed.
