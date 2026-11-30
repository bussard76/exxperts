# T87 Linux gate architecture conformance

Verdict: pass
Reviewed commit: aaa91e03a23f3b70495f293fe3a68db4b2bc478c
Level: 2 confirmed. No binding architecture finding.

## Scope and evidence

The exact candidate is the fetched `origin/agents/t87-rebase-implementation` head. The target is upstream v0.16.2 `b898e851813b4da0211e6a049e9537160391091f`, an ancestor, and the original PR source is `5fcffe1036b2d6f867d6583b29822c4985d36fba`. Its target-relative diff has 80 paths: 78 product/test paths and two fork-only evidence reports. Excluding the two reports, its tree matches `929ae657fae9840238a55de03c151f5962e94a8b`. The prior candidate `a3ad7b91c9573efe0d3b7e9e22c6f6c5bcfe89bd` had 75 paths, 73 product/test and the same two reports. The five additional paths are the Room Edit smoke and four stylesheets listed below; no previous path disappeared. One existing evidence report also changed.

Read the amended task at `f935640a1ebff3412b46a4f76bcde6ab48c2ae5e`, RoomBox approval `7ff65c77c1a4037ae2d747d87a21c1ca8344992d`, grant-parity decision `cf976f79548380add5c8099941b3687305260a24` and review `e057ec8e8088a82064b84beea57a50ebd5d4a11c`, the independent Windows folder-wait R2 source note, prior conformance PASS `b0e5eda69bd1316c9292ad94152b5fe4c0309bc5`, and exact-head Tester functional PASS `5b3125f25586b6fb5b70d1f00d193f9007b1c8a4`. The dispatch's exact task and pins govern instead of generic issue lookup. The same-project architect protocol, coordinator rules and fork safeguards apply; no maintained architecture document is present.

## Boundary conformance

| Area | Static finding |
| --- | --- |
| Prior approved contribution | The four workspace routes, feature dependencies and private file, host association and RoomBox seams remain the already reviewed Level-2 contribution. No product source outside the four CSS files changed since prior conformance. The route set, dependencies, data flow, internal server exports and platform-specific composition therefore retain the prior review's scope. |
| Folder wait | `room-settings-routes.ts` owns one private-composition installation, rejects duplicates and has no reset; it imports Windows wait as a type only and obtains the factory result at each of the four route call sites. `room-socket.ts` installs its existing `fileToolsWait` at module initialization in the existing socket-to-routes direction. Missing required Windows wait refuses; this seam carries no authorization or durable state. |
| Existing grant and RoomBox | Target-relative `persistent-room-workspace-policy.ts`, `room-files.ts` and `folder-offer.ts` are unchanged. The existing canonical-path hash grant remains authoritative, with no persisted inode identity or selection protocol; replacement at the same canonical path between operations is outside that grant's guarantee. The previously reviewed ephemeral owner/connection binding, unique-current checks and boxed refusal remain unchanged. |
| Linux repairs | `31-viewer.css` adjusts the Mac viewer glyph; `41-room-model.css` wraps reason text; `48-settings-look-skills.css` widens update slots; `49-settings-look-skill-pages.css` adjusts line boxes. These scoped styles introduce no export, route, dependency, protocol, durable state, approval or platform integration. The Mac-specific selector is presentation only. |
| Approval fixture | The sole `room-edit-last-message-smoke.ts` change extends the existing button lookup to `.ask-panel` and `Run once`. Existing assertions and product approval logic are unchanged; the fixture selects the existing approval control. |

No unapproved interface, forbidden import, contract, durable store, data flow or permission change was found in this coarse conformance review. No new security or load cases were investigated.

## Independent gate status

The independent full Linux gate on the exact head failed, exit 1, 523/526. Ask-Panel and Remote-Settings-Readonly passed their isolated reruns; Container-Forward failed again, and later phases were unmeasured. Native acceptance remains unmeasured. The architecture verdict does not decide a gate exception, acceptance or publication; the Controller owns those decisions.

This review is static only. No build, application launch, test, gate, native check, networking change or attack reproduction was performed.
