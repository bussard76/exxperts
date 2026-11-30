# T24 upstream port final functional re-evaluation

Reviewed commit: 67f9fdc4a31ac4212291ccf070610c0f4a8d16e2
Reviewed tree: 17a46f63aeeb19eb993d2d875db46935fd4aa6a3
Parent: 44dac6a93aeb09abdefa5106b169403ad42187b1
Verdict: pass

What this change does: the rework separately observes suggestion requests in the two away-limit windows while preserving the chat observations. Opt-in controls inject a synthetic request through the existing loopback fake gateway to prove the restored assertions detect it. No functional defect was established in the exercised flow; the functional-only verdict does not waive the binding Linux gate.

Architecture impact: level 3 for the accepted port (server-owned producer, live delivery and composer); this rework changes only an existing smoke. Independent Level-3 conformance is outstanding.

## R2 findings and status

| R2 finding | Classification and status |
| --- | --- |
| 1. Full Linux gate red | Tests debt, major, open: the gate on parent `44dac6a93aeb09abdefa5106b169403ad42187b1` built successfully but failed 8 files, 492/500, exit 1. This is not a full gate on the reviewed final head. Resolve or separately decide disposition with evidence; this review grants no exception. |
| 2. Reopen and return lost suggestion-call observations | Tests debt, major, corrected: both original chat checks remain, independent suggestion checks cover the same intervals, and both injected controls are rejected as detailed below. This was an assertion-preservation gap, not an established functional defect. |
| 3. Focused Stop selection exhausted heap | Tests debt, major, open: the full candidate pages smoke and focused transfer passed, but the focused Stop selection failed before its target row. The same selection exhausted heap on v0.16.2; matching symptoms do not prove the same cause or universal behavior. Diagnose and restore focused coverage. |
| Repeated identical prompts can lose context | Edge-case debt, minor, open: retain the last three completed exchanges when text repeats and add a fake-provider case. |
| Observation loader pins | Tests debt, minor, open: revalidate source, transformation, anchors and controls when socket or compiler output changes. |
| Imported tests' target-specific red evidence | Tests debt, minor, open: obtain missing target-specific red evidence without weakening assertions. |
| Release documentation for the additional model call | Tests debt, minor, open: document provider retention and possible cost on the appropriate later branch. |

The previous report is signed commit `bfeb3f3b7abb4d353f169c177f8d309a615fbfd5`, reviewed parent tree `fc1579497909511c21290730e18c7691e9a8729b`. Of the eight full-gate failures, `settings-look-ai-setup-ui` passed alone; seven failed alone. A separate v0.16.2 comparison reported matching symptoms for all seven, but product code and helpers were not all identical, six baseline cases and its build lack established project-journal attribution, and matching symptoms do not prove common cause or authorize an exception. See `/home/developer/controller-exxperts/evidence/t24-upstream-port/v0162-r2-baseline/report.md` and the R2 raw logs. Later phases after a thrown failure are not claimed reached; partial skips remain as recorded in R2. The Controller owns baseline and combined-branch decisions.

## Scope and checks

The exact fork tip, candidate commit, tree and parent match the dispatch; target v0.16.2 `b898e851813b4da0211e6a049e9537160391091f` is an ancestor. The parent-to-candidate diff changes only `apps/web-server/scripts/persistent-room-away-limits-smoke.ts`; no product, source pin or unrelated test changes. A multiset comparison retains all 54 parent assertion lines verbatim and adds three assertions, including the two restored counts. The historical socket and loader SHA-256 values remain `a199a972fa277fd02b96f102f99ede6159839b00dd8248560ff337d197c31892` and `d836b987469f71ba013ffd6a6cbfc5f445dd72116d7cc1a604f45e5ad5551384`. Target-relative diff is 59 paths under `apps/`, with no whitespace errors. I read the accepted Level-3 spec and its architecture review `a4d8ab38bc05549a6fda58e3514b3d4dc7dba3c9`, Developer Rework R2 and raw R2 evidence. The effective `core.hooksPath=.githooks` came from shared Git config. The hooks were initially executable, but the candidate checkout removed the tracked hook directory; after I escalated, the Controller restored untracked same-project `.githooks`, `tools` and `factory.config.json` links, and I reverified the executable hooks and guardrail before commit. No hook setting changed or bypassed. A pre-existing lockfile modification was preserved in a named stash before checkout; the candidate tracked tree was clean before testing.

Normal `npm ci` with lifecycle scripts passed, including MCP patch and Chromium installer invocation. Installed Chromium revision 1223 reported Chrome for Testing 148.0.7778.96. The app build completed before browser testing. Commands used explicit `FACTORY_CONFIG=/home/developer/controller-exxperts/factory.config.json`, `GATE_TASK=T24-UPSTREAM-PORT`, `GATE_WORKER=t24-upstream-port-reeval`, `GATE_ROLE=Tester`, `GATE_AGENT=codex`, `GATE_MODEL=gpt-6.1-terra`, `GATE_DISPATCH=ctx_ef42b1e32b48` and the unchanged `/home/developer/controller-exxperts/full-gate.sh` host-lock wrapper. Raw logs and true exits: `/home/developer/controller-exxperts/evidence/t24-upstream-port/tester-ctx-ef42b1e3/`.

The unchanged normal `npm run smokes -- --jobs 1 persistent-room-away-limits-smoke.ts` exited 0, 1/1 in 108.9 seconds, with no skip notice. The runner suppresses passing child output; installed Chromium, no skip notice and source control flow establish reachability through case 19, rather than retained individual browser frame transcripts.

| Control | Actual exit | Observed evidence |
| --- | --- | --- |
| `T24_AWAY_SUGGESTION_CONTROL=reopen` | 1, expected | Exactly one fake-gateway suggestion and no chat; the original chat assertion passed and `opening the room sends no new suggestion request, got 1` rejected the injection. |
| `T24_AWAY_SUGGESTION_CONTROL=return` | 1, expected | Cases 1–9 reached; exactly one fake-gateway suggestion and no chat; the original chat assertion passed and `returning to the room sends no new suggestion request, got 1` rejected the injection. |

Both controls ran the unchanged `npx tsx apps/web-server/scripts/persistent-room-away-limits-smoke.ts` through the same host-lock wrapper with the corresponding environment variable, and the evidence-local verifier passed for each. These intentional failures are test mutations, not evidence of unsolicited product traffic. The normal run and controls used the exact candidate's tracked product and test files; only this untracked report was drafted while the controls ran.

The parent full gate passed producer, consumer and real integration smokes, lifecycle and observation checks, Wallet and lab coverage; this final rework did not change their source. Those parent results are a bounded main-flow spot-check, not a new full gate on final HEAD. Parent evidence distinguishes attempted writes from browser receipt and does not prove delivery of an aborted response. The lab recorder covers configured hosts and transports only; observed totals are not a complete bill, and same-user isolation is not established.

## Preview acceptance for open points

- Exercise Settings and room editing, including approval prompts and a loopback connector, and check their visible results; the failed gate rows need separate diagnosis.
- In a shared room, stop an answer and send a new answer from the other window; check that it completes.
- Send the same prompt more than once and inspect the next suggestions for useful context.
- Generate suggestions, switch rooms and reconnect, and check that old suggestions do not return; pin maintenance itself is not visible in preview.
- Try suggestion generation and its keyboard controls in the preview; missing target-specific red evidence is not directly visible to a user.
- Check the provider and cost information accompanying suggestions when release documentation is available.

No full suite was rerun on final HEAD; no Docker, native platform, real provider, account, data, security/load testing, integration, publication or baseline exception was performed. Level-3 conformance and the combined branch gate remain separate Controller steps.
