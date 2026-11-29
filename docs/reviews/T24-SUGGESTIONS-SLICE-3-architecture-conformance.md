# T24-SUGGESTIONS-SLICE-3 architecture conformance

Reviewed commit: 1a08f703e77b767f4796f19618a93f24b1d8f47b
Verdict: pass

## Scope and authority

This is a coarse level-3 conformance review of the integrated Suggestions product diff from fork-main merge base `40247f221286afe4b1195ce28dfc0d98547f6ce4`, and the level-1 test-only supplement from `eb9582afb033176a6028de793b9995cf156e31f3`. It uses the exact local Developer object; no merge was made. ADR-0009, the accepted T24 spec and its recipient-scope and answer-identity amendments authorize the server-owned same-provider call and the correlated leading-window protocol. The recipient-scope spec review at `62aed38e09913dfe767389b52ed02b5f94d35c7f` passes with binding ownership, no-replay and privacy precision. Issue #24, the architect and coordinator protocols, Slice 1 functional review and Slice 2 functional and architecture reviews were also consulted. `ARCHITECTURE.md` is absent.

## Boundary findings

No blocking architecture finding was identified.

| Seam | Assessment |
| --- | --- |
| Producer and provider | `room-socket.ts` invokes the existing isolated worker using the answer provider's configured absorb model, with bounded text context, timeout, no tools and existing usage accounting. This is the data flow and `suggestions` usage category approved by ADR-0009 and the spec; no new provider, dependency, route or durable suggestion store was found. The separate thinking-sweep lab instrumentation in the mixed diff has its own prior conformance review. |
| Identity and delivery | `persistent-agent-turns.ts` assigns a non-enumerable internal answer ID; queued-return projections retain only their existing fields. The only new wire identity is the approved `answerId` in `answer_lifecycle` completion and `suggestions` frames, not the private turn or steer observations. Lifecycle and result use the existing leading owner/adopter socket, with current leader checks and no observer registry, fan-out or replay path. The UI accepts a live matching completion on its current socket, room and thread and clears state at the relevant boundaries. |
| Composer | The existing composer interfaces gain the approved optional suggestion inputs; these are a changed interface within the accepted Slice 2 seam, not a new exported symbol. Text remains a placeholder or an explicitly accepted draft, without an action path. Slice 2 conformance independently reviewed this seam. |
| Test-only supplement | The six changed files are under `apps/web-server/scripts`; production source, package manifests and lockfiles are unchanged by the supplement. The isolated child installs the synchronous delegated loader before the normal server entry; the loader pins the canonical source and transformed digest, verifies its four guarded insertions and reversal, and deregisters. A bounded private scalar recorder and server socket-send wrapper observe attempts without adding a production hook, route, wire field or persisted observer. The design, mechanism and startup-cleanup reviews in `controller-exxperts/evidence/t24-lab-final-gate` approve this specific bounded mechanism; they do not authorize a general product observer. |
| Imports and interfaces | Inspection of the integrated product diff found no unapproved new public export, route, dependency, persisted state, product flow or forbidden import. Existing usage accounting persists usage metadata, as explicitly authorized; suggestion content remains ephemeral. The approved socket frames and composer interface changes are the stated contract changes. |

## Evidence and limits

The independent Tester report at `57682a23f863fda03a96115d4315914aea4bb835` passes this exact head on Linux test merge `1595dd7dd350d6ef334495630e5947bfdeaa6ce3`, with build and 386/386 smokes passing. This conformance verdict depends on that independent functional evidence, including its adoption, displaced-owner, queue and unled-scheduler controls. It does not replace it or establish additional functional coverage. The report records an initial focused-chain execution-order failure followed by a passing rerun, npm vulnerability/deprecation and Vite chunk warnings, platform-specific smoke portions skipped or delegated, and no native macOS, Windows or Docker gate. Its observation is instrumented and timing can change; emission and send records are attempts, while browser frames establish receipt. Normal cleanup was observed; the EADDRINUSE exercise demonstrates abrupt process teardown, not child `finally` or `app.close`, nor every asynchronous startup failure.

The approved stale proof is staged: the real older request is observed aborted after newer prompt/invalidation/start and before release, with the newer completion and result received; separately synthetic consumer frames demonstrate rejection of an old ID after invalidation and after a newer completion. It does not demonstrate delivery of a canceled old model response to the browser. The tracked integration and consumer assertions preserve these distinct claims. The Tester also audited preservation of existing assertions and fixture paths, including the narrowed exact-job scheduler check; literal assertion comparison alone does not establish reachability. This review inspected the supplement's assertions and diff, and relies on that independent audit and full-suite execution for the broader tracked expectations.

Debt retained from the Tester: repeated identical prompt text can be excluded from the last-three-exchange context by the uniqueness filter, and the test loader's pinned digest and anchors require maintenance and renewed review when its target or transform changes. These are not expanded into logic-edge-case findings in this coarse architectural review.

`git diff --check` passed for the reviewed product diff. No full suite, native gate, Docker, real provider or account was run for this review. The pre-existing unrelated worktree modification to `package-lock.json` was left untouched.
