# T87-MAC-WORKSPACE-SIDEBAR architecture spec

Verdict: pass

Spec: `/home/developer/controller-exxperts/specs/t87-mac-workspace-sidebar-ready.md`, SHA-256 `d4a6cab8d3a4271652e9d92d743ff0eadebd2e56db963af97f0876c12d227c69` (Controller directory is not a Git checkout). Product review base: published trial `5c9aee47c3d63926542c5870333f9cc148be3ef5`. Review branch base: fork main `cfb747309798ace94bae0c3c040c318ff9374cf2`.

Level: **1 confirmed**, provided the change stays inside the existing UI flow and its private component wiring. The room socket and workspace HTTP contracts, ownership, authorization, and server behavior remain unchanged. Decision: none needed; a public interface, wire contract, server ownership, or new dependency would require reassessment.

## Fit checklist

| Requirement | Owning module and seam | Boundary/data flow | Evidence or required change |
| --- | --- | --- | --- |
| Current room readiness | `App.tsx` socket effect and `WorkspaceFileBrowser` | Existing server `ready` to current socket handler to sidebar | `room-socket.ts` registers the box before binding and emits `ready` after `bindSession`; the existing frame has `persistentAgentId` and `conversationId`. `App.tsx` checks `wsRef.current === ws`. Bind any sidebar signal to this socket and the matching current room and thread; `connected`/WebSocket `open` is not readiness. |
| Initial failure | `WorkspaceFileBrowser.tsx` root listing | Existing `listWorkspaceFiles` GET; `fetchJson` retains HTTP status and error code in `ApiRequestError` | The initial effect runs before readiness and an empty `entriesByPath` stops refreshes. A bounded recovery of a pre-ready `503 box_failed`, or a safely deferred first request, fits without a new seam outside the UI. See binding tests below. |
| Authorization and empty state | `room-settings-routes.ts`, `room-live-sessions.ts`, existing browser UI | Existing per-request policy, binding and owner checks remain authoritative | No shortcut around `workspaceBoxFor`, ambiguity, `policyNow`, or HTTP errors. Null root, empty listing, 403 and persistent 503 remain distinguishable as existing UI permits. |
| Local and shared UI | Existing `readyFrame` producer and `App.tsx` consumer | The same identity fields are emitted for both local and shared server frames; shared frames additionally carry conversation data | Preserve shared reconciliation and current behavior. Do not require a new frame field or change suggestion processing. Older mismatched client/server combinations were not verified and are not established as a supported contract by this review. |
| Parallel candidate | Existing room socket | #24 candidate `be49a12bf92985a9a504398b7a89cd7e875e99cc` also changes `room-socket.ts`, not this trial's sidebar files | Keep room sidebar code and tests separate during development. Require exact combined-SHA verification before any joint handoff; this review does not certify that combination. |

No `design/<feature>/` artifact or logic diagram was supplied for this bounded correction. The spec, diagnosis, and traced producer/consumer establish the needed existing flow; the synthetic regression and real producer/consumer check below are required evidence, not a claim that the Mac symptom was reproduced.

## Prefactoring

None required. Keep coordination local to the existing socket and browser UI; do not add a server route, protocol, dependency, or access bypass.

## Findings and binding Developer instructions

1. Write the red test against the real room UI with an invented configured room and folder, an actual current room socket, a deterministic gate holding its accepted `ready`, and observable workspace GETs. Supply synthetic `503 box_failed` before readiness and a valid listing after release. Demonstrate the existing visible failure then the corrected invented entry; if deferring the GET, first demonstrate the premature GET and failure on the base, then prove no GET before matching readiness and successful listing after it. No fixed sleeps or real data. Exercise the existing server's `ready` producer and UI consumer together at least once, rather than testing a fabricated ready callback alone.
2. Cover both orderings: failure settles before ready, and ready arrives while the initial failed GET is still in flight. At most one recovery for that eligible failure and connection; an old failure must not overwrite a later success or initiate an unbounded retry. If deferring, cover the equivalent in-flight and reconnect ordering without introducing duplicate requests.
3. Deterministically switch room and thread while requests or readiness are held; release old results and old/replaced socket frames and prove they neither render old entries nor trigger a request for the new selection. Close and reconnect the same room and thread: the replacement socket must become ready itself, stale readiness must not authorize it, and a matching new ready can recover the eligible listing. Preserve existing generation guards.
4. Test a persistent `403 workspace_read_forbidden` or `grant_changed`, and a persistent `503 box_failed` after readiness: show the genuine error and assert bounded request counts, including repeated ready/refresh events as applicable. Keep working listings, null root, empty root and ordinary refresh behavior; exercise a current shared-server room using the existing ready frame and its shared payload. Existing assertions remain intact.
5. The source diagnosis is plausible, not a verified native root cause: original HTTP code, native reload and post-ready worker/binding outcomes are unknown. Synthetic success proves only the specified recovery path. Front's native check on the tested SHA remains outstanding; reassess if subsequent observation rules out the hypothesis.
