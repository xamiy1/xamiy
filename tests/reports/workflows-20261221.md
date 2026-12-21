# XAMİY Workflow Scenario Report

- Generated: 2026-12-21T06:39:09.779Z
- Seed: `20261221` — deterministic replay: `node tests/workflow-scenarios.js --only <group>:<index>`
- Scenarios: **3000** total (1000 personal · 1000 business · 1000 advanced)
- Steps executed: **28514**
- Runtime: 1225.6s
- Result: **ALL PASSED**

## Summary by group

| Group | Scenarios | Steps | Passed | Failed |
|-------|-----------|-------|--------|--------|
| personal | 1000 | 9551 | 1000 | 0 |
| business | 1000 | 9471 | 1000 | 0 |
| advanced | 1000 | 9492 | 1000 | 0 |

## Discovered issues

_No crashes, state corruption, silent-validation failures or DOM inconsistencies were discovered._
## Data pools used by the generators

- Person/company names: 21 variants (Arabic, English, emoji, HTML-injection, quotes, 180-char, numeric)
- Amounts: 8 valid + 8 edge (0, negative, NaN-string, 1e21, hex, blank)
- Quantities/prices/tax: 10 valid + 12 edge
- Dates: 7 relative/absolute valid + 4 invalid
- Categories: 8 personal + 8 business · Search/hostile strings: 8 + 5 hostile
- Action pool: 48 distinct workflow actions (22 personal · 37 business · 44 advanced), frequency-weighted

