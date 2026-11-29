# TFASTLANE-GATE-DISPATCH-EVIDENCE review, round 1

Verdict: pass
Reviewed commit: 1474929125e075cd40610fbb4d6c8105b47422ca
Base: 42b555a7c5d2b5aa7541c525a09cd971693a9175
Gates: not run; the full diff is Markdown-only and the task specifies static review. Browser/API checks are not applicable to this documentation-only change.
Ponytail: full diff reviewed; no findings. The change documents attribution and timing evidence for the existing Controller gate runner. Looks good; checked against the installed runner, wave caller and audit.

## Spec checklist

| Requirement | Evidence | Check | Status |
| --- | --- | --- | --- |
| Explicit dispatch for temporary worker checkouts; registered worktree fallback | `docs/coordinator.md:77`, `docs/dev-workflow.md:159`; `~/controller-exxperts/gate.mjs:38-57` | Static comparison: explicit dispatch takes precedence; a matching worker record can supply it | Pass |
| Controller integration waves have no worker dispatch | `docs/coordinator.md:77`, `docs/dev-workflow.md:159`; `~/controller-exxperts/wave.mjs:15` | Static comparison: wave sets integration attribution and no worker dispatch | Pass |
| Verified host-lock marker supports queue-to-start and start-to-finish | `docs/coordinator.md:79`; `~/controller-exxperts/gate.mjs:86-113` | Static comparison of marker validation and journal timestamps | Pass |
| Missing or invalid marker supports only queue-to-finish, with split unknown | `docs/coordinator.md:79`, `docs/dev-workflow.md:159`; `~/controller-exxperts/gate.mjs:98-113`; audit `2026-11-29-1.md:5` | Static comparison: unverified start is set to finish and cannot establish the split | Pass |
| Ordinary spawn timing | `docs/coordinator.md:79`; `~/controller-exxperts/gate.mjs:80-97` | Static comparison: spawn timing begins at slot acquisition before process launch | Pass |
| Relative link resolves | `docs/dev-workflow.md:159`, `docs/coordinator.md:71` | Target file and `gate-setup-evidence` heading exist | Pass |
| Level 1, two existing Markdown files only; gate commands, rules and runtime unchanged | Full diff from base | Path and diff inspection; no exports, dependencies or runtime changes | Pass |
| Whitespace and conflict check | Full diff; temporary merge of current `origin/main` into reviewed head | `git diff --check` passed; merge already up to date, no conflicts | Pass |
| Data and outward effects | Full diff | No secrets, real data, untrusted rendering, executable changes or external-system effects introduced | Pass |

## Findings

None.

## Debt candidates

None.

No changed behaviour or tests were added; public-entry-point and test-mutation checks do not apply. The task explicitly excluded a GitHub issue and separate Developer report. The pre-existing local `package-lock.json` modification was not part of the reviewed commit or changed by this review.
