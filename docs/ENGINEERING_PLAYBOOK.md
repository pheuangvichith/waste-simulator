# Engineering Playbook — Agent Reference

> Verified 2026-12-08 against `feat/proposal-alignment-p2` (HEAD `8720f66`) + `main`.
> Verification: `npm run build` ✅ · `make test` **47/47 OK** ✅
> Companion: Obsidian note `10 - Engineering Playbook Review` + `11 - Progress Log`.

## 0. Standing rule (MUST)

After finishing **any** work item, append an entry to the Obsidian Progress Log
(`~/Documents/Obsidian Vault/Waste Simulator/11 - Progress Log.md`) with:
date · task · files touched · verification evidence (build/tests) · next step.
This keeps context recoverable even if the chat context is lost.

## 1. Frozen files (clean diff required vs `main`)

- `ds-pipeline/`
- `web-simulator/src/engine/v2/`
- `web-simulator/src/data/`
- `web-simulator/WEB_HANDOFF_SPEC.md`
- `web-simulator/model_artifacts.schema.json`
- `presentation-assets/`
- `web-simulator/package.json`, `web-simulator/package-lock.json`

> Any change to the DS pipeline or `src/data/v2_model_bundle.json` requires a
> **v2.3.0 re-freeze**: re-run the pipeline, regenerate the bundle, update
> `MODEL_CARD_V2.md`, `docs/PROGRESS.md`, presentation assets, and parity tests.

## 2. Verified status of the 17-item playbook

Legend: ✅ confirmed real · 🔁 already done · 🟡 partially done / needs correction · 🚫 blocked by freeze

| # | Item | Status | Evidence |
|---|---|---|---|
| 1.1 | Double-count growth | 🔁 done | `model.ts:211` (city), `:313` (scenario) both `per_capita_growth: 0` |
| 1.2 | WtE / recycle cap / burn floor | 🟡 | `wte_share...: 0` hardcoded; `scaleInf=clamp(recycleTarget/0.11,0,2.2)`; `overflow_burn_share=clamp(openBurn*0.45,0.05,0.5)`. **`wteRatePct` does not exist** in `SimulationParams` |
| 1.3 | `km32ExpansionPct` stuck in custom | 🟡 | `applyPreset` copies params; `updateParam` sets custom but keeps expansion; **`phase2` URL param absent**; `cap` = `initialCapacityKt` not expansion |
| 1.4 | Guardrails 2040 + VC 830/832 | 🟡 | `endPoint = series[last]`; hardcoded "2040"; `evaluateGuardrails` has no `selectedYear`; 830 vs 832 = 0.24% cosmetic |
| 1.5 | Collection % mismatch | 🟡 | `CrossRegionalPage:85` uses `collected/total`; prefer relabel, not formula change |
| 1.6 | Policy Lab `scope` | ✅ | `policy-lab/App.tsx` never reads `scope`; default `spatialScope='prefecture'` |
| 2.1 | Selection bias + zero-fill | ✅ | `keep_mask` 126/217; `food/yard.fillna(0)` guarded by `both_org_na`; no `audit_selection_bias`/MICE |
| 2.2 | Duan smearing | 🔁 done in 07 | `02_train` uses bare `expm1`; `07_scientific_hardening.py` HARDENING 5 already has Duan `1.2161±0.0179` → only labelling left |
| 2.3 | land_area + CLR | 🟡 | area-decoupled already in `07`; CLR/ILR missing; **`pct_other` absent** → use `pct_unaccounted` |
| 2.4 | MC 2000 + LHS + truncnorm + Dirichlet | ✅ | `dynamics.py:896` 300; `09_export:129` 150; `sensitivity.py:242` 200; clip normal; no qmc/dirichlet/copula. Watch bundle size (~13× fan) |
| 2.5 | VC harmonic + WtE stack | 🟡 | `vc_harmonic_m2_s=1512.0` hardcoded preset; **WtE stack already separated** in `climate.py:147-167` → drop that half |
| 2.6 | Log-normal noise + OOB bootstrap | ✅ | `03_stress:158` clip noise; `boot_lao_pred[b]` no OOB filter |
| 2.7 | Jump double-count + quadrature + OU | ✅ | `05:471` vol includes jumps; `:487` mixed-unit quadrature; `:705-711` clip+renormalize (not ILR); `:826` lyapunov mislabel |
| 2.8 | log1p scale + rounding | ✅ | `benchmark.py:419-420` rounds before R²; no Spearman / R²(log y) |
| 3a | presentation-assets stale | ✅ | `summary_report.md:1` v1.5; `story:47` 0.7761/42.4% vs v2.2.0 0.7776/42.88% |
| 3b | PROGRESS Section 2 legacy | ✅ | `## 2 ... (v1.7-ds-hardened)` not marked superseded |
| 3c | tests + merge | ✅ | 47/47 pass; `feat/combined-ui-v2` 3 ahead, fast-forward |

## 2b. P0 web fixes — completed 2026-12-08

- **1.2 ✅** `wteRatePct` added (types + presets + Inspector stepper + URL `wte`);
  recycle cap `2.2 → 4.1`; overflow burn floor removed when `openBurn = 0`.
- **1.3 ✅** expansion resets on cap change, `wb2025` baseline, URL `cap`, and
  custom initial load (starts from BAU, no inherited 143%); `phase2` param added
  (parse + share).
- **1.4 ✅** guardrail year uses `endPoint.year`; dry VC reuses the city value
  unless wind/mix are changed.
- **1.5 ✅** column relabeled `Formal Collected % (pre-overflow)`.
- **1.6 ✅** Policy Lab forces `scope=vientiane` on mount.
- Verify: `npm run build` ✅ · `make test` **47/47 OK** ✅

## 3. Corrections to apply before coding

- Add `wteRatePct` to `SimulationParams` + preset defaults + Inspector stepper + URL serialization + i18n (1.2).
- 1.3 rule: on entering custom via `updateParam`, reset `km32ExpansionPct` unless an explicit `phase2` param is supplied — **`phase2` does not exist yet; add it** (or use a dedicated expansion param).
- CLR: use `pct_open_dump/pct_landfill/pct_controlled/pct_unaccounted` (no `pct_other`).
- Drop 2.2 (Duan), 2.3 denominator, 2.5 WtE-stack from scope — already implemented.
- 1.2 heading "clear WtE to 0%" is wrong; intent is "pass WtE through param".

## 4. Phased plan

**P0 — Web quick wins (no frozen files)**
1.1 (done), 1.2, 1.3, 1.4, 1.5, 1.6 → verify build + `make test` + Playwright.

**P1 — Communication/labels (no frozen files)**
2.2 label conditional median, 2.3 partial-r docs, 3b PROGRESS legacy label.
3a presentation-assets: **done 2026-12-08** (text numbers aligned to v2.2.0 under
explicit user approval; charts NOT regenerated — chart 05/08 remain the Ridge-layer visual).

**P2 — DS v2.3.0 re-freeze (unfreeze required)**
2.1, 2.3 (CLR), 2.4, 2.5 (VC), 2.6, 2.7, 2.8 + regenerate bundle + update docs + parity tests.

**Git**: commit UI + #6 → merge `feat/combined-ui-v2` → `main` (ff) → separate PR for P2.

## 5. Verification commands

```bash
cd web-simulator && npm run build
cd .. && make test            # 47/47
# preview: http://127.0.0.1:4180/ (default year 2035)
```

## 6. Open decisions

1. Start P0 / P1 / P2?
2. Section 2 = full v2.3.0 re-freeze or audit/report only?
3. `wteRatePct` = real Inspector slider or engine-only (expert)?
4. Merge order: commit UI+#6 first, or squash?
