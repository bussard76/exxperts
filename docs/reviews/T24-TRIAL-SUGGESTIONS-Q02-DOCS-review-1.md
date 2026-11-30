# T24-TRIAL-SUGGESTIONS-Q02-DOCS review, round 1

Verdict: pass
Reviewed commit: ecf1aab8cbe586f2268d4c7ed1792838f9d45afd
Parent: e2f8c48fff9f60a4e39ea93806248ec41ab11a8b
Gates: documentation-only review; build, smokes, browser and runtime checks not run as expressly directed.
Ponytail: full candidate diff reviewed; no findings. This amendment documents model selection and preserves the existing delivery contract. Looks good.

## Spec checklist

| Requirement | Evidence | Status |
| --- | --- | --- |
| Exact two-file Markdown scope and level 1 delta | Diff from exact parent changes only ADR-0009 and T24 spec; no code, interfaces, dependency or data flow changed. R2 confirms the selection delta is level 1 within the existing level 3 flow. | Pass |
| Authority | Both documents record Sascha's two 2026-11-30 quotations and Front IDs `msg_1a8306a230c7` and `msg_782f9173f697`. Supplied spec SHA-256 is `7bf7ede95dbb1bfae2c5720d9b3cc63cb671783375eba9691e72064f097e16d3`; binding R2 `cec0785398a17dfc9c432d149968f0ba6d38b80f` passes. | Pass |
| Named provider rules | Both specify `openai-codex/gpt-6-luna`, `anthropic/claude-haiku-5-5`, and `anthropic-api-key/claude-haiku-5-5`, ahead of custom or Memorize preferences. The key provider uses its own key even without a custom profile. | Pass |
| Fallback and failure | Both specify the exact-provider `processes.absorb` fallback for other custom or gateway providers with undefined smallest tier, preserving gateway ID, endpoint and auth. Absent or mismatched lock, unregistered model or missing provider auth prevents the call; no cross-provider fallback. | Pass |
| Thinking and diagram | Both require explicit `thinkingLevel: "off"`; the sequence diagram names the same-provider selection and thinking off while retaining token and timeout limits. | Pass |
| Historical and unchanged contracts | Old Q02 selection and no-mapping language are explicitly superseded. No contradictory operative model rule remains in the two documents. The diff preserves Q01 and Q03–Q14, including the existing owner/adopter amendment, context, privacy, cancellation, usage and composer behavior. | Pass |
| Safety and tests | Markdown-only change adds no executable code, fixtures, secrets or external effects and does not alter tests. Public-entry-point and failing-first runtime test requirements belong to the separate product implementation; they cannot be established by this documentation review. | Pass |

## Findings

None.

## Debt candidates

None.

## Review boundaries

The exact candidate and its parent replace the generic merge-base, merge and runtime gate steps for this dispatch. No product, native, Docker or paid API tests were run. The existing unrelated local `package-lock.json` modification was left untouched.
