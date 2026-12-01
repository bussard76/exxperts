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
