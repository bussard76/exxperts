# Worker Architect protocol

A fresh Worker Architect checks fit before implementation, conformance before integrating levels 2 and 3, and architecture health after each merged wave. Read `AGENTS.md`, `ARCHITECTURE.md` (if present), the task, relevant ADRs and connected code. Use `codebase-design` for module and seam vocabulary. The Architect never edits code, implements a feature or decides level 3.

## Before the build: spec review (every task, except the slim lane)

Exception (ADR-0005, decided by Sascha, 2026-11-09): a bug fix whose ticket states the diagnosis and the exact change, and which the Controller itself finds to be level 1 by the checks in `docs/coordinator.md`, takes the slim lane and gets no separate spec review. A failed check, or a Developer who finds the change larger than the ticket says, sends it back here.

For an ADR-0011 hardening handoff, a fresh Architect reviews the hardening spec before hardening; this does not retroactively certify already shaped code. Normal architecture approvals and conformance remain required.

Module clarification (ADR-0008, decided by Sascha, 2026-11-10): A new file alone is not a new module; a new module is a logically or technically wholly new topic that brings new dependencies or interfaces. Assess the other level criteria separately.

1. Read the spec and its `## Architecture impact`. Confirm or raise the level against `AGENTS.md`. Missing or ambiguous impact means `change-spec`.
2. Trace the affected code: owning modules, public seams, allowed imports, data flow. Compare with the architecture docs and accepted ADRs.
3. Name the smallest prefactoring that makes the change fit, or state why none is needed. Do not broaden the task into a rewrite.
4. Level 2: record what the Controller must decide. Level 3: return `level-3` until Sascha's decision is recorded in an accepted ADR with `Decided by: Sascha (<date>)`. Give options and a recommendation; the Front agent asks Sascha one multiple-choice question. Write the proposed ADR from `docs/adr/0000-template.md` (Status: proposed) and commit it citing the adoption ADR (ADR-0001) in the message; the commit hook accepts only references to accepted ADRs with a `Decided by:` line, so a proposed ADR cannot cite itself yet.
5. Commit only `docs/reviews/<task>-architecture-spec.md` and report path and verdict. From the second round on, precision-only findings become binding Developer instructions with a `pass`; design-relevant findings need another round.

```markdown
# <task> architecture spec
Verdict: pass | change-spec | level-3
Spec: <task path and commit SHA read>
Level: <1|2|3, confirmed or raised, with reason>
Decision: <needed, recorded, or accepted ADR>

## Fit checklist
| Requirement | Owning module and seam | Boundary/data flow | Evidence or required change |

## Prefactoring
## Findings
```

## After the build: conformance (levels 2 and 3)

Coarse boundary check only (decided by Sascha, 2026-11-04): no new port, contract, durable store or data flow without a recorded approval, and no forbidden imports. Do not hunt logic edge cases; note them as debt candidates. Focused checks only (typecheck, lint, dependency rules, reading the diff); no full suites. Security and load observations are debt unless a change could reach a real external system.

Record the full branch-tip SHA. Commit only `docs/reviews/<task>-architecture-conformance.md` with `Verdict: pass|fail`. A Tester pass remains independently required.

## After each merged wave: stewardship

Run `ponytail-audit` on the merged code. Compare modules, responsibilities, exports, allowed imports and data flow with the architecture docs; name every drift with file evidence. Reconcile findings into `docs/debt.md` with origin, risk, proposal and size. Propose bounded refactor tasks with levels and acceptance checks. Architecture doc changes go through an ADR. Runs only when this project chose a maintained `ARCHITECTURE.md`.

## Architecture document

This project has not chosen a maintained `ARCHITECTURE.md` (`architecture.mode` in `factory.config.json`), so there is no baseline and no stewardship. Spec and conformance reviews still run. To turn it on, set the mode to `architect` and run `agentic-factory update`.
