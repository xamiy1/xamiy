# CI Visual overflow — diagnosis and required-check decision (obs 36)

## Symptom

The `Visual overflow (real Chromium)` job (`tests/visual-overflow-test.js`) fails on
nearly every GitHub Actions run (~64s), while the same code passes locally
(`npm run test:visual`, ~54s). It is **not** a required check, so merges are not
blocked; the required `Workflow fuzzer` job is green.

## What was tried (2027-01-01, sandbox)

CI job logs and artifacts download from a blob host that is unreachable from the
agent sandbox, so diagnosis was by local reproduction under CI-like conditions:

| Hypothesis | Reproduction | Result |
|---|---|---|
| Real webfonts (Cairo/Tajawal/…) overflow at 360px — sandbox egress blocks Google Fonts, so local runs use fallback fonts | Served metric-identical fonts locally via request interception (@fontsource equivalents of the 6 families/weights in `index.html`) | **All overflow asserts pass** with real fonts |
| Slow runner CPU vs fixed sleeps | Ran pinned to a single core (`taskset -c 0`) with real fonts | **Passes** |
| `CI=true` env differences | Ran with `CI=true` | **Passes** |
| Dependency drift local vs CI (`npm ci`) | Compared installed vs `package-lock.json` | Identical (puppeteer-core 26.3.0, @sparticuz/chromium 158.0.1, Node 22) |

Remaining plausible causes are runner-environment specifics that cannot be
reproduced here: slower/less predictable execution around the test's fixed
sleeps, network-latency font-swap (FOUT) shifting layout mid-measurement, or
runner fontconfig differences. The screenshots artifact
(`visual-shots-<run_id>`) from any CI run shows the exact states.

## Hardening applied (Batch H)

Assertions and thresholds are unchanged; only measurement timing changed:

- New `waitStable()` helper polls until the measured rect/value stops changing
  (settled layout) instead of relying solely on fixed sleeps before measuring:
  landing `.secblk`, overflow-menu (`#topMenu`, now also waits for visibility),
  and BP drawer (`.side`).
- Diagnostics: the test prints `VISUAL ENV` (Node, Chromium version, UA) and
  `VISUAL FONTS` (`document.fonts.status` / family checks) and writes both to
  `tests/visual-shots/env.txt`, which is uploaded with the existing artifact —
  so the next CI failure is self-explaining from the artifact alone.

## Decision: keep Visual non-required for now

Do **not** add `Visual overflow (real Chromium)` to the `protect-main` required
checks until a green run is observed on GitHub Actions after this hardening.
If/when it goes green consistently, the owner can add it via
Settings → Branches → the `protect-main` ruleset → Required status checks →
`Visual overflow (real Chromium)` (the agent token cannot edit rulesets).

Evidence channel for the next failure: download the run's
`visual-shots-<run_id>` artifact — screenshots + `env.txt` pinpoint whether it
is timing, fonts, or a genuine overflow (in which case fix the CSS, not the test).

## Resolution (2027-01-01, same day)

The failure list dumped into the artifact `env.txt` named exactly one failing
check: `Premium swap without secs membership opens BP directly (v107)` — every
overflow assert passed in CI too; fonts were `loaded`, zero page errors.

Root cause in that step: fixed sleeps after `page.reload()` (2.2s + 0.4s + 2s)
raced the slower CI runner boot, so the dots-menu click / swap-item click could
land before the app was ready; and the step edited `localStorage` directly,
which a racing in-memory `save()` could overwrite before the reload.

Fix (assertions unchanged): mutate the live app state (`S.users[S.sess]`) and
`save()`, then wait on conditions — app ready after reload, swap item visible,
`location.pathname` contains `/business-pro/` — instead of fixed sleeps.
Verified locally, then confirmed by a green CI run; see the PR that carries
this fix. With CI green, `Visual overflow (real Chromium)` can be promoted to
a required check in the `protect-main` ruleset (owner action, Rulesets UI).
