# TFASTLANE-UPSTREAM-HOOK-SETUP review, round 1

Verdict: pass
Reviewed commit: 344be006ea8b1460b9221e4413525b5ae498f955
Reviewed tree: d7f4fc60916dc58e867f559295355c001b6021e0
Parent: bd30f40bbdcc5037563d509b4197d9614f2982df
Architecture impact: level 1; documentation within existing workflow boundaries, with no new interface, dependency or data flow.
Gates: documentation-only; runtime, install and browser gates not run as directed.
Ponytail: reviewed the entire parent-to-candidate diff and connected setup policy for the independent reviewer workflow. No findings.

## What this change does

It describes how an approved same-project managed worktree retains shared hook configuration when an exact upstream checkout removes tracked factory files. It tells reviewers to restore only already approved untracked setup links, verify the effective path, executable hooks and guardrail before commit or push, record evidence, and escalate if hooks are unavailable.

## Spec checklist

| Requirement | Evidence | Status |
| --- | --- | --- |
| Exact base and scope | Candidate has the specified parent; only `docs/coordinator.md` and `docs/dev-workflow.md` changed. | Pass |
| Preserve normal hooks and product tree | Both paragraphs retain shared configuration, limit restoration to approved untracked same-project links, forbid staging or product-tree changes, and require verification before commit or push. No bypass, automatic configuration repair or new setup gate is specified. | Pass |
| Evidence and escalation | Both paragraphs require the tested SHA, tree and setup checks; coordinator guidance names the links and Controller escalation. | Pass |
| Existing policy and precedent | Compared `AGENTS.md`, the T24 retro, and reports `bfeb3f3b`, `fa413d53` and `39f4be88`. The text reflects the managed-worktree and restored-link setup, not the forbidden R2 configuration change. | Pass |
| Link and whitespace | `docs/dev-workflow.md` links to the existing `Gate setup evidence` heading in `docs/coordinator.md`; `git diff --check` passes. | Pass |
| Safety and boundaries | No code, tests, protected files, configuration, dependencies, real data, secrets or external system changes occur in the candidate. No runtime behavior or test assertion changes. | Pass |

## Review setup and limits

Fetched the fork refs and verified the candidate tip and `origin/main` match the specified SHAs; the merge base is the specified parent. The explicit task requires reviewing the exact parent and candidate without merging main. The managed checkout's effective `core.hooksPath` is `.githooks` from shared Git config; `pre-commit`, `commit-msg` and `pre-push` are executable and `tools/factory-guardrails.mjs` is available. No hook setting was changed. The pre-existing unrelated `package-lock.json` modification was left untouched and is not part of the candidate or review commit. The review checked the Markdown and its policy context directly; no product flow or runtime gate was run for this documentation-only task.

## Findings

None.

## Debt candidates

None.
