# XAMİY Workflow Scenario Report

- Generated: 2026-12-29T12:22:15.718Z
- Seed: `20261221` — deterministic replay: `node tests/workflow-scenarios.js --only <group>:<index>`
- Scenarios: **300** total (100 personal · 100 business · 100 advanced)
- Steps executed: **2863**
- Runtime: 342.8s
- Result: **ALL PASSED**

## Summary by group

| Group | Scenarios | Steps | Passed | Failed |
|-------|-----------|-------|--------|--------|
| personal | 100 | 943 | 100 | 0 |
| business | 100 | 942 | 100 | 0 |
| advanced | 100 | 978 | 100 | 0 |

## Discovered issues

_No crashes, state corruption, silent-validation failures or DOM inconsistencies were discovered._
## Data pools used by the generators

- Person/company names: 21 variants (Arabic, English, emoji, HTML-injection, quotes, 180-char, numeric)
- Amounts: 8 valid + 8 edge (0, negative, NaN-string, 1e21, hex, blank)
- Quantities/prices/tax: 10 valid + 12 edge
- Dates: 7 relative/absolute valid + 4 invalid
- Categories: 8 personal + 8 business · Search/hostile strings: 8 + 5 hostile
- Action pool: 48 distinct workflow actions (22 personal · 37 business · 44 advanced), frequency-weighted

