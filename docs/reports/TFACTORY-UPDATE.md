# TFACTORY-UPDATE Developer report

## Baseline and architecture impact

Level 3: ADR-0011 changes the Front shaping and hardening boundaries; guardrails remain in the existing hook module. No product interface, dependency, route, store or data flow is authorized. Tested/published baseline: `origin/main` and starting HEAD `8468204a519a06a5fd39ceefe0f36062a708c80c`, containing accepted ADR-0011 `1688a50d3012c1009559e2bb34a53e45892afc96`. Binding spec: `2aae69765a5e503b17afe1bb6201d995ee2a7987:docs/specs/TFACTORY-UPDATE.md`; fresh Architect pass: `54977babcb07922e53163d1c94bb0cffb136dba6:docs/reviews/TFACTORY-UPDATE-SPEC-R2-architecture-spec.md`. Prepared source `eaecada89bb8fdca92894b00cb1fd05681771150` is evidence only.

## Checklist

- [x] Establish base, ADR and fresh spec pass (above).
- [ ] Requirements 1–2: bounded lane, approvals, shaping and test exception — AGENTS, coordinator, dev workflow; documentary cross-check.
- [ ] Requirements 3–4: complete handoff, deferred tests, fresh reviews and hardening — coordinator, dev workflow, architect protocol; documentary cross-check.
- [ ] Requirement 5: reconcile both workflow conflicts, dated server/Mac decisions and preserve history — coordinator, dev workflow; compare target and issue-22 records.
- [ ] Requirement 6: guardrails through actual hooks — staged symlink, alternate rules, prior/local main including invalid config and zero SHA, missing object, deletion, independent review and ancestor coverage; failing-first and passing tests.
- [ ] Requirement 7: preserve existing safety, language, models, capacity, review, gates and outliers; signed-off protected commits and normal hooks — documentary cross-check.
- [ ] Metadata and signed-off design review, tracked hashes, project overrides — manifest and review protocol; hash verification.
- [ ] Self-review every requirement and binding instruction, list files, tests, assumptions and debt; targeted checks and attribution.
- [ ] Merge current origin/main, rerun affected suites, push task branch; independent Tester, conformance and wave remain Controller's subsequent work.
