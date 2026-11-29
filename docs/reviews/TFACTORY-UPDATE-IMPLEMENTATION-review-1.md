# TFACTORY-UPDATE-IMPLEMENTATION review, round 1

Verdict: pass
Reviewed commit: 0ba4eb6875a32b305b92c4b05325965f06a5e2f4
Gates: build and smokes passed; 386/386, with partial skips noted below.
Ponytail: full diff reviewed; one test debt candidate below.

## Scope and evidence

What this change does: it aligns the factory workflow with the accepted bounded Front design lane and updates existing Git hook guardrails and their tests. It preserves the normal hardening and independent integration path.

Reviewed against `docs/specs/TFACTORY-UPDATE.md` at `2aae69765a5e503b17afe1bb6201d995ee2a7987` and the binding passing R2 architecture review at `54977babcb07922e53163d1c94bb0cffb136dba6`. Current origin/main and merge-base were both `8468204a519a06a5fd39ceefe0f36062a708c80c`; its history contains accepted ADR-0011 `1688a50d3012c1009559e2bb34a53e45892afc96`. Merging that main into a temporary branch from the candidate was already up to date: tested commit `0ba4eb6875a32b305b92c4b05325965f06a5e2f4`, tree `1d9258a6f41cb76a664533489240f2a514924f49`. The nine-path diff is mixed, not documentation-only.

| Spec / acceptance item | Location and independent check | Result |
| --- | --- | --- |
| Base, fresh spec review, accepted decision and level 3 | Pinned spec, R2 review, ADR and commit ancestry; report baseline | Pass |
| 1–2: bounded opening, approvals, shaping, safety and assertion integrity | `AGENTS.md`, `docs/coordinator.md`, `docs/dev-workflow.md`; compared with ADR-0011 | Pass |
| 3–4: closure, exact handoff, hardening order, independent review and conformance | Same workflow sections, diagram and `docs/architect-protocol.md`; compared with ADR | Pass |
| 5: server Front, Mac constraints, conflict reconciliation and history | Both workflow documents and diagrams compared against main; `docs/reports/issue-22.md` and existing reviews unchanged | Pass |
| 6: symlink and alternate rules protection; prior/local main, fallback, deletion, missing object and review coverage | Actual hooks exercised in disposable invented-data Git repositories; five candidate tests pass; corrected independent prior-config fixture also passes | Pass, with test debt below |
| 7: preserved decisions, gate, review and safety rules | Full diff, protected rules and history compared with main and spec; signed-off protected commits cite ADR-0001 or ADR-0011 | Pass |
| Metadata and scope | Five changed tracked factory-owned hashes match `.factory/manifest.json`; `AGENTS.md` remains user override; no package or lockfile change, new dependency, product export or route | Pass |
| Failing-first and final | Candidate hook tests against unchanged base: 4 fail, 1 pass; candidate: 5 pass; post-gate corrected fixture: 5 pass | Pass, with test debt below |
| Review and design comparison | `docs/review-protocol.md`; signed-off controls/flows remain functional checks, other visual differences go to Front | Pass |
| Data and boundaries | Diff and tests use invented fixtures and local disposable repositories; no changed external-system path or rendered untrusted content; no secrets found | Pass |

The change stays at the specified level 3 under ADR-0011; no new product interface, dependency, transport or data flow was found. The review assumes the documented single factory and normal six-worker smoke load. The old factory gate and review are historical evidence, not this verdict.

## Gates and functional check

Fresh checkout `npm ci` completed with normal lifecycle scripts (exit 0); its retained log is `/tmp/tfactory-review-ci.log`. The log confirms the MCP adapter patches, including the shared-server patch; Playwright Chromium launched successfully at version 148.0.7778.96. Before the gate the checkout was clean at the tested SHA. The first detached launch was interrupted by the execution environment before the build completed; the completed run was launched again in a persistent session. Its full command, on project exxperts, dispatch `ctx_f348f0cc1321`, worker `tfactory-update-implementation-test1`, role Tester, was:

```sh
GATE_TASK='TFACTORY-UPDATE-IMPLEMENTATION' GATE_WORKER='tfactory-update-implementation-test1' GATE_ROLE='Tester' GATE_AGENT='codex' GATE_MODEL='gpt-6.1-terra' ~/controller-exxperts/full-gate.sh bash -c 'npm run build && npm run smokes'
```

Gate exit 0; complete log `/tmp/tfactory-review-gate.log`. All 386 smokes passed; `persistent-room-localfiles-secret-floor-smoke.ts` passed with parts skipped, and `artifact-export-smoke.ts`, `full-access-skills-folder-smoke.ts`, `persistent-room-localfiles-secret-floor-smoke.ts`, and `room-files-routes-smoke.ts` passed with portions only another system runs. There were no failed smokes and no isolated reruns. After the gate, the public hook checks passed again in disposable demo repositories; no new product flow or extra native test was introduced.

## Findings

No functional defects found.

## Debt candidates

| Category | Severity | Where | Proposal |
| --- | --- | --- | --- |
| tests | minor | `scripts/factory-guardrails.test.mjs:68` | Commit each staged prior configuration before overwriting the working file: the loop currently replaces every prior fixture with `{}` before `commit -a`, so it does not test malformed, absent, empty, non-string or invalid previous values as claimed. The corrected independent hook run passed these cases. |
