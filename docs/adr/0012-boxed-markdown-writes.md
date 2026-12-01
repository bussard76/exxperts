# ADR-0012: Boxed Markdown writes

Status: accepted
Date: 2026-12-01
Decided by: Sascha (2026-12-01), option A
Architecture impact: level 3 — room workspace routes, `BoxFiles` and its fenced file-program contract for browser → room → granted workspace writes

## Context

The private trial task `SASCHA-TEST-MARKDOWN-EDITOR-PORT` targets `2e6680f6f0fd61e43c6da26880c8005b47059012`. Its architecture spec review, `docs/reviews/SASCHA-TEST-MARKDOWN-EDITOR-PORT-architecture-spec.md` at `79547f5cdd00c2fe659fcc25f3dc71788b73cb9e` on the separate review branch, raised the boxed write design to level 3. The task calls for SHA-256 revision checks, a same-directory temporary file, fsync, a second revision check and atomic rename, while keeping box-owned paths within the existing workspace protections.

[ADR-0002](0002-room-workspace-access.md), accepted on fork-main, permits room-scoped Markdown access with the same grant, path and tool protections and separately blocks external images. It does not choose this boxed write contract. Trial `room-settings-routes.ts` binds a local Mac room workspace to its live box; `readWorkspaceForBrowser` routes box-owned paths through `BoxFiles`. The existing `BoxFiles.write` and `file-worker.mjs` write replace an existing file in place, take an overwrite flag rather than an expected revision, and preserve the Mac file's owner, access list and tags. Separate read and write calls do not provide the requested checked atomic replacement.

Here **box-owned** describes which fenced file operation opens the workspace file; it does not mean uploading or moving the user's desktop file into another storage location. On the current local Mac trial, a granted room folder is generally read through the room's Mac box; the file remains at its original path. Shared room files and other non-box paths have different owners. The exact eligible paths and behavior when a binding is unavailable must be specified and verified, not inferred from the presence of a desktop UI.

## Options

These are the original proposal options; the later amendments below record the current decision.

### A. Extend the fenced boxed operation (recommended)

Add a narrow revision-checked replacement operation to the existing `BoxFiles` and file-program interface. The operation reads the original inside the fence, compares the expected SHA-256 revision, writes and fsyncs a temporary file in the same directory, rechecks the revision and safely resolves the destination before rename, and removes its temporary file on failure. Return a conflict and current revision on mismatch; keep the draft in the editor. A fresh competing write after the final check can still win the race before rename: this is not an atomic compare-and-swap against arbitrary external writers.

The route and operation must recheck room and conversation, effective read/write permission, grant fingerprint, selected box binding and fenced target as late as the design permits. Define how a revocation or binding change during the operation prevents or reports a write, and how ancestor and leaf symlinks, path replacement, errors and cleanup are handled without falling back to host access. Specify and test what happens to macOS owner, mode, ACLs, extended attributes and tags: rename replaces the inode and can differ from today's in-place behavior. Preserve required metadata safely or explicitly resolve any loss and failure behavior before building; do not assume replacement preserves it.

A user can edit a granted local Mac workspace Markdown file in the trial, with conflict handling and the requested atomic replacement, if its box and permissions support the operation. The original local file is accessed through the box; it is not copied into box storage. This option adds a security-sensitive internal protocol and needs platform-specific design and verification, but retains the requested editor experience and protection boundary.

### B. Boxed Markdown is read-only

Open boxed Markdown for viewing with `readOnly: true` and reject writes on the server even if the room otherwise permits them. Permit editing only for non-box paths where a safe revision-checked atomic writer is available and authorized; its availability and protections must be established in the revised spec, not presumed from PR #88's host filesystem code.

On the current local Mac trial, Markdown in a normally box-bound granted workspace would therefore open read-only: the user could view and search it but could not save edits in the app. Its original local file still enters the fenced read operation; it is not moved into the box. This avoids a new boxed write protocol, but materially reduces the requested trial experience and leaves existing in-place metadata behavior unchanged. Unavailable box binding must fail closed rather than silently switch to a host writer.

### C. Explicitly choose a weaker write guarantee

Only if Sascha chooses it, define a specific alternative, such as a revision check followed by the existing in-place boxed write. The revised contract must name exactly which atomicity, conflict and durability guarantees are surrendered, the interval in which another writer may be overwritten, what happens on interruption or full disk, and the resulting metadata behavior. The existing grant, binding, path and symlink protections remain mandatory under ADR-0002; a weaker write guarantee does not authorize bypassing the box.

A user could edit the original local Mac file through the box, but might lose an external edit or see a partially updated file under the chosen failure conditions. This can retain the current writer's metadata behavior but changes the requested save promise; neither the risk nor a particular weaker contract is approved by this draft.

## Decision

Option A. Decided by Sascha on 2026-12-01: “ja annehmen”.

The original acceptance retained the residual race with external writers between the final revision check and rename and required defining and testing macOS owner, mode, ACLs, extended attributes and tags when replacing the file. The later amendment below changes the Mac Room-Box write path; metadata effects still require evaluation and testing.

### Earlier amendment — 2026-12-01

Front relayed Sascha's response in `msg_89a7ad5f511c` on 2026-12-01: “Aber wenn das passiert, ist die Änderung halt weg. Das ist ja nun nicht so schlimm, oder?” This addresses the loss of a pending edit if the server crashes.

Front's interpretation in `msg_89a7ad5f511c` on 2026-12-01 was to use the existing fenced writer process, with no new helper, process type or exclusive writer/owner protocol. It called for a temporary file in the same directory and atomic rename to leave the destination completely old or completely new, never partial; leftover temporary files would be cleaned on a later save or startup only when ownership is proven, or have a harmless, hidden reserved name. The later decision below supersedes that temp-and-rename promise for Mac Room-Box targets only.

This interpretation supersedes the R4 helper/ownership decision proposal. It does not change effective workspace grants, request-time path safeguards, the revision conflict check, or the required evaluation and testing of Mac metadata effects. A metadata-only Mac probe remains conditional if needed.

### Mac Room-Box decision — 2026-12-01

Front relayed Sascha's decision in `msg_dd09197a9a8e` on 2026-12-01: “An Ort und Stelle, Halbdatei-Risiko akzeptiert”. For Mac Room-Box targets, use the existing `BoxFiles.write` path in place, without a new helper, process type or exclusive writer/owner lock. The original must be pre-opened for writing without truncation and without following symlinks, and its revision checked for conflict before changing any bytes.

This keeps the actual inode and its metadata, including ACLs, extended attributes, tags, ownership and mode ordinarily preserved by the existing writer. Sascha accepts that a crash mid-write can leave a partial file; this path has no old-or-new guarantee. The existing effective grants, request-time path safeguards and fence protections remain mandatory, as do evaluation and testing of Mac metadata effects. The original atomic replacement plan remains in place for non-Box host/shared owners.

## Consequences

The Controller must revise the task's exact route and internal operation contracts, error and conflict states, ownership, permissions, metadata behavior, and race boundaries and obtain a fresh architecture spec review. The route and dependency additions still need their level-2 approval. No option expands workspace grants or permits external image fetching.

Acceptance evidence must use invented files and fake box interfaces through public routes, including revoked or changed grants and bindings, invalid or symlinked paths, concurrent changes, conflict response, cleanup and failures. A real browser-to-server flow must exercise the producer and consumer, and platform-specific checks must cover any accepted Mac metadata and permission behavior. Existing trial preview, shared-file and #24 behavior remains in scope for regression checks. Independent functional review and level-3 conformance remain required. This decision record makes no product, test, gate or deployment change.

## Slicing

1. Record Sascha's accepted decisions and the residual race; define and test metadata behavior before building.
2. Revise the implementation spec and outside-in evidence for the chosen option, including exact request and result fields and dependencies between any parallel slices. Obtain a fresh independent Architect spec review before building.
3. Implement only the accepted scope test-first; demonstrate the specified failure and conflict behavior, unchanged trial features and the real browser-to-server seam with invented data. Complete independent review and architecture conformance before integration.
