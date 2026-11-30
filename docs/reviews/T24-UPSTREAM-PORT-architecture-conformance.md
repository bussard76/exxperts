# T24 upstream port architecture conformance

Reviewed commit: 67f9fdc4a31ac4212291ccf070610c0f4a8d16e2
Reviewed tree: 17a46f63aeeb19eb993d2d875db46935fd4aa6a3
Verdict: pass

## Architecture impact

Level 3: the accepted server-owned post-answer call and correlated live socket delivery change data flow. ADR-0009, decided by Sascha, and its leading-window amendment approve this design; the Controller-local port spec and signed spec review `a4d8ab38bc05549a6fda58e3514b3d4dc7dba3c9` bind this port. The Thinking Sweep Option B decision approves the private lab guard. This conformance verdict is independent of functional review, gate status and any branch disposition.

## Boundary review

No unapproved architectural drift found in the coarse review.

- `room-socket.ts` owns the one post-answer suggestion producer. It selects `processes.absorb` for the answering provider, requires matching provider and configured authentication, invokes the existing isolated worker without tools, and bounds context, output and time. Suggestion state is process-local; usage is separately recorded as the approved `suggestions` kind. No new durable suggestion store was found.
- The existing leading owner/adopter receives the approved `answer_lifecycle` invalidation/completion and Q07 `suggestions` frames, correlated by room, thread and answer ID. Generation and delivery check the current leader; the new sends bypass the turn replay buffer. Cancellation/version state and client live-completion matching keep the ephemeral seam. The target sender, scheduling, stop and asker paths remain present.
- `App.tsx` accepts matching live messages for the current room/thread and clears on relevant lifecycle and connection events. The existing composer receives text suggestions and implements insertion without sending, cycling and dismissal within its existing input, mention and composition handling. The accepted fixture uses the existing gallery.
- The lab startup guard and controlled fake-provider launcher suppress the existing producer only in the marked lab process. The existing sweep and recorder contracts remain in place. The marker is an accidental-misconfiguration control, not same-user exclusivity; recorder coverage is limited to configured hosts/transports and observed socket totals are not a complete bill.
- Target-relative changed paths are all under `apps/`: no dependency or lockfile changes, new routes, production observer or unrelated factory paths. Added imports are Node built-ins or existing project modules; no forbidden import was identified. The `UsageKind` addition and composer props are the interfaces already specified for this port, not additional unapproved contracts.

## Observation and fixture evidence

The candidate source SHA-256 is `a199a972fa277fd02b96f102f99ede6159839b00dd8248560ff337d197c31892`, loader SHA-256 `d836b987469f71ba013ffd6a6cbfc5f445dd72116d7cc1a604f45e5ad5551384`, and detached fixture SHA-256 `9121edc85d101f4a97ade2d20a4e57074700c544fde82ea9359a20fd10a209e6`; I independently matched these bytes. The Controller's independent pin review records normalized transform `2e848a51e98a84e50eb3c9107055483a37f901ba430c6a139f459baa608771be`, unique ordered anchors, guard/reversal and negative controls for those exact socket/loader snapshots, with the later anchor scopes inspected. The dependent observation child, recorder, observation smoke and lifecycle integration script match the approved source integration bytes; the target-adapted detached fixture is separately pinned above. The R2 Tester reports the actual port observation smoke passed, including canonical one-load, deregistration, recorder controls, cleanup and browser receipt. Instrumented emission/write attempts do not by themselves establish browser receipt; receipt is separately observed in the exercised windows.

The final commit changes only the away-limit fake-provider smoke. Its two separate suggestion counts retain the existing chat observations for reopen and return, and its opt-in controls inject only a fake loopback suggestion. The final independent functional review `fa413d531a6c1445935a698c5c2a0ba56cc50899` reports the normal smoke passed and both injected controls failed at the intended restored assertions. This supports the corrected observation scope, without claiming unsolicited product traffic or a full gate on final HEAD.

## Evidence limits and outstanding work

Exact v0.16.2 `b898e851813b4da0211e6a049e9537160391091f` is an ancestor; candidate tree and fork head match the requested pins. No merge was made. The Controller-local spec is authoritative; the requested `gh issue view specs/t24-upstream-port.md` is not a valid GitHub issue identifier. Read the accepted source ADR and lab spec, Developer mapping and independent pin evidence, final functional report and R2 report `bfeb3f3b7abb4d353f169c177f8d309a615fbfd5`. A target-relative whitespace check passed. No build, gate, Docker, native checks or real provider calls were run for this review.

The parent full Linux gate remains **failed: 492/500, exit 1**, despite its build and exercised T24 flows passing; it was not rerun on this final head. Seven isolated failures had matching baseline symptoms, but the baseline evidence has attribution and comparability gaps and matching symptoms do not establish common cause or authorize an exception. The focused Stop selection exhausted heap on both candidate and baseline without establishing common cause. The functional pass is not a gate waiver. Controller must resolve or separately decide those open matters and the later combined-branch disposition.

Existing debt candidates remain: repeated identical prompts can lose suggestion context; the observation loader pins require revalidation on source or compiler changes; missing target-specific red evidence and later release disclosure of provider retention and potential cost remain outstanding. This review does not expand scope to repair them.

The shared `core.hooksPath=.githooks` was left unchanged. The exact candidate lacks tracked factory setup, so untracked links to the same project's existing `.githooks`, `tools` and `factory.config.json` were created as directed; hooks were executable and the links were not staged. An unrelated pre-existing lockfile change was preserved in a named stash before checkout. The reviewed tracked product tree was clean and unchanged when the report was prepared.
