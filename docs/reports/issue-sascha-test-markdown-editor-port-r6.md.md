# Markdown editor port R6 developer report

## Architecture impact

Level 3: approved editor-to-workspace GET/PUT and checked existing BoxFiles writer; host and shelf retain atomic replacement. Trial base: `2e6680f6f0fd61e43c6da26880c8005b47059012`; reference: `8ed27f62843e0252bf5326897f0096a074ad6c8c` over `461e6485bf932f5cba85ac3dde8e0104e47d5dec`.

## Acceptance checklist

- [ ] Public GET/PUT contract, remote policy, strict paths, bytes, bounds and sanitized errors; current authorization at waits, dispatch and disclosure.
- [ ] Box checked writes via actual one-shot producer and worker: held descriptor, no-follow, identity, permissions, revision, free space and legacy behavior; no atomicity claim after write begins.
- [ ] Host and shelf checked atomic replacement, permissions, quotas, holds and cleanup.
- [ ] Edit, Preview and RAW, toolbar, find, task checks, local images and links; preserve bytes without edits.
- [ ] Manual, shortcut and timed saves, including in-flight newer edits, errors and unknown outcome reconciliation.
- [ ] Scoped drafts and Save/Discard/Cancel guards for tabs, files, rooms and conversations; suspend autosave during guards.
- [ ] Conflict handling: reload and checked Keep mine with fresh authorization and revision.
- [ ] Preserve #88 contextual tests and #87/#24 regressions, all preview types, tabs, tree, navigation and native opener.
- [ ] Reconcile ten approved dependencies and lock against trial, preserve notices, attribution and lifecycle setup.
- [ ] Capture actual red evidence on exact trial for route, editor flow and checked box seam before production edits; retain assertions.
- [ ] Run attributed targeted non-native smokes, build, typechecks and applicable browser gates; record results and native limitations.
- [ ] Document visible behavior, self-review each item against named tests, commit signed changes and push private branch.

## Evidence and assumptions

The existing uncommitted lockfile delta was saved as a Git stash and copied to the Controller evidence directory, then applied to the trial lockfile without replacing it. Graph: no; first file edited after 5 tool calls. No graph was used for this work.

Red-test baseline: trial parent `2e6680f6f0fd61e43c6da26880c8005b47059012`, checklist-only HEAD `8684f1c9eb87218b002729a966ddbc4a6521d81f`, with the preserved unrelated lockfile delta. `workspace-markdown-route-smoke.ts` fails at GET 404; `workspace-markdown-box-write-smoke.ts` runs the real `BoxFiles.write` producer and `file-worker.mjs` with an invented boundary and shows stale revision is ignored; the unmodified #88 `workspace-markdown-raw-ui-smoke.ts` fails waiting for a Markdown response from the real app. Raw logs, exit codes and test-only diff are in `/home/developer/controller-exxperts/evidence/sascha-test/markdown-editor-port/developer/`. An initial route run failed for missing built runtime; the reported red was rerun after the attributed trial build succeeded. Normal `EXXETA_SKIP_BROWSER_INSTALL=1 npm ci` succeeded; its log records MCP patch and skipped browser download.

Hook setup: the configured `.githooks` path was absent in this fresh trial worktree when the initial checklist commit and push occurred, so those hooks did not execute. The approved same-project `.githooks`, `tools` and `factory.config.json` links were then restored, without changing Git configuration; subsequent commits and pushes use them.

Initial boxed-write slice: `workspace-markdown-box-write-smoke.ts` now covers a stale revision through the actual producer and one-shot worker, a matching revision with inode/mode preservation, and an invalid surrogate rejected before dispatch. The first green is partial evidence only; it does not yet cover the required full checked-write contract or route. Raw first green and invalid-content red/green are in the Controller evidence directory.

A further `workspace-markdown-box-write-smoke.ts` red/green case replaces the fenced target with another inode containing the same bytes; checked writing now refuses that replacement. This slice is incomplete and is not ready to integrate: route, editor, full authorization, failure, permission, bound and legacy tests remain open. No acceptance checklist item is complete. There are no dependency or NOTICE changes; native and packaged evidence remains for Front. The uncommitted lockfile delta is unrelated, preserved in the named stash and Controller patch, and is not included in commits.

The initial commit `8684f1c9eb87218b002729a966ddbc4a6521d81f` and its first push were made while the configured hook directory was absent. Its signed commit exists, but normal hook execution did not happen for it; the coordinator must decide how to repair or accept that evidence gap before this branch can meet the dispatch's normal-hooks requirement. Subsequent commits and pushes used the restored same-project links. No production or real data was used. The existing editor flow, route, remaining box tests and all final acceptance checks are still pending.

The coordinator resolved the prior provenance gap by requiring a new continuation branch; the old branch remains unchanged. On `agents/sascha-test-markdown-editor-port-verified`, each of the four original commits was reapplied in order without committing, then committed normally with DCO and the executable approved hooks. Before replay, the effective hook path, all three executable hooks, project links, generated runtime declarations and successful normal npm-ci lifecycle were verified. The resulting tree `c81acd11833887ff795f4daff7d792fc042a4256` exactly matches old head `0f58a7232eca6e7ca393be9d56d29f75457df9cb`; the old-to-new commit map and setup evidence are in the Controller evidence directory. The old hook gap remains a historical fact and is not attributed to the recreated commits.

Continuation progress: `workspace-markdown-route-smoke.ts` exercises a public shelf GET/PUT, stale revision, malformed UTF-8 and maximum escaped content; `workspace-markdown-box-route-smoke.ts` sends a timed-out checked write through the real one-shot worker and verifies `write_outcome_unknown`; `workspace-markdown-box-write-smoke.ts` also covers denied original, missing, symlink and legacy write cases. Their latest focused runs passed; this is partial evidence, not completion of the R6 contract or security review. A normal npm ci with the approved editor additions completed with lifecycle scripts; raw command logs and exit files remain in the Controller evidence directory. The editor integration is a partial work in progress and its full browser acceptance remains untested.

A specification conflict remains: the exact #88 contextual browser test in `workspace-markdown-raw-ui-smoke.ts`, in the held-PUT cases, asserts that Discard restores the pre-save `NOTES` bytes even when `route.fetch()` already completed the write. R6's `editor-flow.md` says Discard performs no write and does not undo a save already committed, while the dispatch also requires preserving every #88 contextual assertion and never weakening tests. These cannot both hold in that case; coordinator disposition is required before changing the assertion or implementing contradictory behavior.

The continuation's attributed build passed. The first integrated #88 browser run reached real editing and the navigation guard, then hit a strict-locator failure because trial tabs keep inactive editors mounted. The same test's status locator was scoped to the visible existing pane without removing assertions; the next run progressed through early guard cases and failed because Escape did not dismiss the guard (`ui-progress-scoped.log`, exit 1). The guard and remaining browser flows still require implementation and tests. The UI editor's callback is kept stable per tab so rerenders do not restart its load effect. A build was rerun after that change, since the first build overlapped the edit.
