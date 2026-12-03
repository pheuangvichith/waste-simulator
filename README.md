# Cross-Regional Waste Density & Waste-Sector Emission Simulator

> **SIC Center 2026 — *"Innovation for Better Society"* (Lao PDR)**  
> **Primary Dynamic Physical Model (`v2.2.0` Freeze) + Cross-Regional Empirical Benchmark (`v1.7`)** — เครื่องมือจำลองนโยบายขยะและมลพิษ 15 ปีของนครหลวงเวียงจันทน์จาก **IPCC 2019 Vol. 5 Closed-Loop Physics**, ข้อมูลอุตุนิยมวิทยา **NASA POWER MERRA-2**, ดาวเทียม **Climate TRACE v6**, **Eurostat `env_wasmun` (`<=2018` spin-up)**, และข้อมูลเปิดจริง **126 ประเทศ** *(designed for directional scenario comparison, not official point forecasting or RCT causal attribution; see [`MODEL_CARD_V2.md`](ds-pipeline/waste_model/MODEL_CARD_V2.md) and [`MODEL_CARD.md`](MODEL_CARD.md))*

## TL;DR

- **Zero-Fit Global Physics (`All 126` Primary):** Pure IPCC 2019 Vol. 5 mass-conserved engine validated against EDGAR AR5 `4.A–4.C` achieves `R²(log1p) = 0.7776` (`Pearson r = 0.887`, `MedAPE = 42.88%`, `Lao PDR = 0.907x`, global median model/observed ratio `0.817x`) with zero statistical parameter fitting (`115`-country input-only provenance subset: `R² = 0.7694`; `119`-country target-audited sensitivity: `R² = 0.8004`).
- **Dual Vientiane Calibrations Explained:** `Field 2024` (`1,167 t/d`, `1,028,914` pop, GGGI/JICA/WB PWMP) captures full Prefecture generation including landfilling at KM32 (`1.05 Mt` remaining), whereas `WB 2015 Legacy` (`637 t/d`, `~997k` pop) reproduces the historical What a Waste 2.0 city survey baseline used in `v1.7`.
- **KM32 Overflow & MCF Trap:** Without new capacity, `BAU` overflows KM32 in **Year 6** (`2.36 Mt` overflow, Yr15 `102.90 t CO₂e/km²/yr`). Adding a sanitary cell (`MCF = 1.00`) without gas capture (`pwmp_sanitary_no_lfg_trap`) delays overflow to **Year 10** and lifts Yr15 GHG to `122.46 t/km²/yr`; combining source separation + LFG + Phase-2 capacity (`integrated_zero_overflow`) eliminates overflow (`0 t`) and cuts Yr15 GHG to `68.02 t/km²/yr`.
- **Sample Selection Criteria (`217 → 126` Countries):** Countries pass strictly on complete observed non-target inputs (`land_area > 0`, `MSW > 0`, `pop > 0`, valid WB treatment sum `90–110%`, non-null collection rate) plus positive EDGAR solid-waste GHG (`4.A + 4.B + 4.C > 0`), isolating Solid Waste from `4.D Wastewater`.
- **Quick Reproducibility:** Run `make test` (`47` unit, parity, and bundle-link tests), `make run-v2` (generates frozen `v2.2.0` JSON report with git/SHA-256 metadata), or `make bundle` (zero broken Markdown links).

---

## Primary Model (`v2.2.0`) vs Legacy Cross-Sectional Baseline (`v1.7`)

| Aspect | **Primary Presentation Model: `v2.2.0` (`ds-pipeline/waste_model/`)** | **Legacy Empirical Benchmark: `v1.7` (`ds-pipeline/scripts/02_–08_`)** |
|---|---|---|
| **Command / Output** | `make run-v2` → `waste_model_v2_report.json` (`SCHEMA 2.2.0`) | `make run-offline` → `web-simulator/src/data/model_artifacts.json` |
| **Governing Core** | Closed 7-fraction × 9-fate mass balance + IPCC 2019 `DOCf` + dual Legacy/Sanitary capacity & carbon stocks + piecewise 100-yr spin-up + separated WB recycling/compost/AD | Cross-sectional `Ridge (alpha=2.0, log1p)` + `65% Ridge / 35% FOD` inertia + K-Means `k=3` (`29.40` reference) |
| **126-Country Validation** | **Primary (`All 126`):** `R²(log1p) = 0.7776`, `r = 0.887`, `MedAPE = 42.88%`; **Input-Provenance (`115`):** `R² = 0.7694`; **QC-Clean Sensitivity (`119`, non-primary):** `R² = 0.8004` | `5×10` CV `R²(log1p) = 0.7761 ± 0.0642` (Median APE `42.4%`) |
| **Vientiane Field Calibration** | **Prefecture Field 2024 (`1,167 t/d`, `1,028,914` pop):** `BAU` overflows **Yr 6** (`2.36 Mt`, Yr15 `102.90 t/km²/yr`); `PWMP No-LFG` spikes (`122.46`); `Zero-Overflow` stays `0 t` (`68.02`) | **WB 2015 Legacy (`637 t/d`, `997k` pop):** `BAU` crosses `29.40` empirical reference at `3.94y`, Policy at `13.71y` |
| **Air Pollution & Dispersion** | Multi-pollutant + EF range `[7.0..25.0 kg/t]` + screening-level Apte/Holzworth Box `ΔC (µg/m³)` via true monthly harmonic `VC` | Wiedinmyer `9.8 kg/t` emission loading (`kg/km²/yr`) + `2.0×` dry-season multiplier |
| **Cumulative Horizon** | **`t = 0` = baseline snapshot (`0.0`); accumulates strictly over `t = 1..15` (`15` annual intervals)** | **`t = 0` = baseline snapshot (`0.0`); accumulates strictly over `t = 1..15` (`15` annual intervals)** |

For live stage presentation & the interactive v2 web simulator, **`v2.2.0` (`ds-pipeline/waste_model/`) is the primary physical model**, while **`v1.7`** continues to serve the empirical cross-country benchmark (`K-Means k=3`) and backward-compatible `model_artifacts.schema.json` contract.

---

## Key Verified Results (`v1.7-ds-hardened` Cross-Sectional & IPCC Cross-Check Baseline)

- **100% Real Open-Data Inputs + Documented Proxies (`126` Countries × `42` Columns; `78` with EDGAR `4.C` PM2.5):** Built from **World Bank *What a Waste 2.0*** + **WB Open Data API (2015–2024)** + **EU JRC EDGAR 2025 AR5 GHG (`1970–2024`) & v8.1 Air Pollutant PM2.5 (`1970–2022`)**, alongside explicitly documented engineering proxies (`pct_open_burn`, `2.0×` dry-season multiplier). Preserves true missing EDGAR PM2.5 cells (`NaN`, not `0.0`) and strictly isolates Solid Waste (`IPCC 4.A + 4.B + 4.C`) by stripping out **`4.D Wastewater`** (**78.18%** of Laos waste-sector GHG in 2018; **77.1%** 2017–2019 mean).
- **Global Empirical Critical Reference Benchmark (`K-Means k=3`):** Establishes **`29.40 t CO₂e/km²/yr` [95% CI: 19.71–41.43]** (`empirical_critical_reference` / `tipping_point_value`, Cluster 2 median, `n=51`) and Early Warning **`17.12`** (P25), with 80% subsample stability `ARI = 0.8029` across `High-Control` (`JPN, KOR, SGP` — selected by highest `pct_controlled`), `Low-Density` (`LAO, KHM, IND`), and `High-Stress` (`THA, VNM, PHL, IDN`) clusters + 7 WB regions. Interpreted as an empirical reference benchmark (since `log_solid_ghg` is inside the clustering feature set), rather than an exogenous non-linear planetary threshold.
- **Validated Statistical Core & Honest Uncertainty (`Ridge`, `alpha=2.0`, `log1p`, 5 physical features):**
  - `5×10` Repeated CV `R² (log1p)` = **`0.7761 ± 0.0642`** | **Median APE = `42.4%`** (raw-scale pooled `OOF R² = +0.0136`, fold-mean `CV R² = -1.7577`, `MAPE = 106.4%` driven by heteroscedastic right-tail microstates; fold-safe **Duan Smearing = `1.2161 ± 0.0179`** improves non-microstate `n=112` `R²_orig` `0.5084 → 0.5979`, vs `Gamma GLM` `log1p R² = 0.7091`, `Tweedie p=1.5` `0.4223`).
  - **Area-Decoupled & 11-Spec Confounder Audit (Nested `RidgeCV`):** Removing land area (`log Total GHG ~ log Total MSW + mgmt`) lifts `CV R²` to **`0.8401`** (`r = 0.9094`), which reduces concern about shared-denominator coupling (`partial r` controlling for `log1p(Area)` = **`0.7926`**; non-microstate `>= 5,000 km²` `n=107 r=0.8564` vs small/microstate `n=19 r=0.8508`; `GHG/ton ~ mgmt` = `0.1307`). Under Income controls (`CV R² = 0.7821`), `pct_controlled` stays `-0.2921` while `collection_rate` attenuates `59.9%` (`+0.2436 → +0.0977`), and under continuous `log1p(GDP)+DisposalOnly+WhereMissing+Vintage` controls (`CV R² = 0.7832`) `collection_rate` attenuates `72.9%` (`+0.0659`), alongside Laos's `4.42×` national disposal-site (`0.1447`) vs Vientiane city (`0.6389 kg/cap/day`) measurement gap.
  - **Leave-Laos-Out & 10-Peer LOCO:** Laos baseline check **`1.25%`** (`0.6468` vs `0.6388`), drifting to **`22.07%`** on EDGAR 2024; 10-peer LOCO spans `1.3%` (`LAO`) – `305.4%` (`IND`); Blind Leave-EAS-Out `LORO R² = 0.8892` (`LAO 6.84%`). Note on PM2.5: Laos's `1.68%` (`3.81` vs `3.75`) is a **single-country consistency check** (not physics validation, as non-LAO ASEAN peers differ by `3.8×–36.9×`, global median `5.25×`).
  - **Out-of-Fold Temporal Drift (`5×10` CV):** `0.7773` (2018) → `0.7453` (2022) → **`0.7292` (2024)**.
- **Vientiane 15-Year Scenario Explorer (100-Yr FOD Spin-Up + Mass-Conserved True IPCC Tier-2 Cross-Check, `t=1..15` Accumulation):**
  - **Prefecture (`3,920 km²`, `997k` pop, `162.5 kg/km²/day` — `within_training_p95` `1,014.49`):** **BAU** deterministic Ridge reaches **`45.60 t CO₂e/km²/yr`** (**95% Param CI `[34.69–59.38]`**, **Full 95% Pred PI `[8.42–169.17]`**; benchmark crossed ~`3.94 yrs`), whereas **Policy Action** stabilizes at deterministic Ridge **`30.21`** (**95% Param CI `[24.23–36.89]`**, **Full 95% Pred PI `[5.19–112.82]`**; ~`13.71 yrs`), buying **`+9.77 yrs`** and lowering cumulative 15-yr (`t=1..15`) modelled burden by **`570,948 t CO₂e`** (`~8,275 cars/yr`), **`~6,646–23,737 t PM2.5` emission loading** (`[7.0..25.0 kg/t]` EF range, centered on `9,305.0 t` at `9.8 kg/t`; **`kg/km²/yr`**, NOT ambient `µg/m³`), and **`1,671,998 t`** uncollected waste. Monte Carlo still estimates **`60.1%` 15-yr benchmark breach probability under Policy Action** (vs `95.0%` BAU): strong risk reduction, not elimination.
  - **True IPCC Tier-2 Process Cross-Check (`DOC/DOCf/MCF/F/GWP28`, Mass-Conserved):** Laos national wood+food+yard+paper check yields `0.7746` vs EDGAR `0.6388` (`+21.26%`, within `±30%`). On Prefecture, independent process physics confirms Policy Action stabilization (`33.25 → 31.01` vs Ridge `30.21`) and steeper BAU buildup (`62.07 t CO₂e/km²/yr`), avoiding `944,171 t CO₂e` (`~13,684 cars/yr`).
  - **4-District Urban Core (`348 km²`, `380k` pop, `697.65 kg/km²/day` — `93.7th` %ile, `within_training_p95` at `t=0`):** Downscaled exploratory scenario starts at **`84.39 t CO₂e/km²/yr`** (`Year 0`); Policy stays below `P95` (`1,011.88` at Yr 15) and avoids `170,844 t CO₂e` + `3,546.5 t PM2.5` loading, whereas **BAU crosses `P95` at Year 9 (`1,397.82`)** and **Urban Stress crosses `P95` at Year 6 (`1,841.93`)** (extrapolation warning active).
- **Optional Advanced Appendix Modules:**
  - **Information Entropy & 4-Simplex Merton Jump-Diffusion + OU SDE (`5,000` paths × `180` months):** Calibrated on `1995–2024` ASEAN EDGAR returns (`LAO` modern drift `+6.14%/yr`, Hurst `0.9579`); Low Policy unconditional P50 crossing = **`12.67y`** (`S(5y) = 98.84%` vs BAU `18.24%`, `simplex_invariance_max_err = 4.44e-16`).
  - **Downscaled Geo-Climate Explorer (`geo-climate-v1`):** Invariant `Core_5` Ridge + 6-trait IPCC Table 3.3 adapter across `10` global cities (`Vientiane` within `P95`; mega-cities `Bangkok/Hanoi/Seattle/Moscow` carry explicit `high_density_extrapolation_warning`).

---

## Visual Highlights

![Vientiane 15-Year v2 Simulation](presentation-assets/charts/05_vientiane_3level_projection.png)
![Scientific Hardening: Area-Decoupling and IPCC Tier-2 Physics](presentation-assets/charts/13_scientific_hardening_ipcc_and_decoupling.png)

---

## Google Colab Notebooks (Run Step-by-Step in Browser)

The [`notebooks/`](notebooks/) folder has 8 Google Colab notebooks. Each one splits a pipeline script into titled Markdown and Code cells, and they also run locally in Jupyter. When opened in Colab (either via **Open in Colab** or from **Google Drive**), the setup cell checks your local / Google Drive workspace first (`USE_GOOGLE_DRIVE = True`), or clones from GitHub and auto-fetches missing raw files if needed. Formulas, seeds (`RANDOM_STATE=42`) and output paths are the same as in the matching `ds-pipeline/scripts/*.py`.

**Offline: these 4 run right away after `git clone` / in Colab, using only the tracked clean data:**

| Notebook | Pipeline Step | Colab |
|---|---|---|
| [02_train_and_export.ipynb](notebooks/02_train_and_export.ipynb) | K-Means benchmark, Ridge model shootout, FOD Vientiane projections, charts `01`–`05`, `09` & `model_artifacts.json` | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/02_train_and_export.ipynb) |
| [03_stress_test_volatility.ipynb](notebooks/03_stress_test_volatility.ipynb) | 6-axis volatility stress test, bootstrap CI, Monte Carlo fan, charts `06`–`08` | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/03_stress_test_volatility.ipynb) |
| [06_run_geo_climate_engine.ipynb](notebooks/06_run_geo_climate_engine.ipynb) | Geo-climate engine experiments, 10 global cities, interactive custom-city sandbox, chart `12` | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/06_run_geo_climate_engine.ipynb) |
| [07_scientific_hardening.ipynb](notebooks/07_scientific_hardening.ipynb) | Area-decoupled audit, mass-conserved IPCC Tier-2 FOD, Param CI vs Pred PI, P95 bounds, chart `13` | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/07_scientific_hardening.ipynb) |

**Raw data needed: run `00` first to fetch the World Bank / EU EDGAR archives (~300 MB), then `01a` → `01b` → `05`:**

| Notebook | Pipeline Step | Colab |
|---|---|---|
| [00_fetch_raw_data.ipynb](notebooks/00_fetch_raw_data.ipynb) | Download & SHA-256 verify the raw WB / EDGAR archives | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/00_fetch_raw_data.ipynb) |
| [01a_data_gate_audit.ipynb](notebooks/01a_data_gate_audit.ipynb) | Phase 1 data & scale gate audit | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/01a_data_gate_audit.ipynb) |
| [01b_prepare_data.ipynb](notebooks/01b_prepare_data.ipynb) | Cleaning & merging into `clean_merged_dataset.csv` (`126 × 42`) | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/01b_prepare_data.ipynb) |
| [05_entropy_and_stochastic_math.ipynb](notebooks/05_entropy_and_stochastic_math.ipynb) | Shannon entropy / MI, 55-yr EDGAR dynamics, Merton jump-diffusion + OU SDE, charts `10`–`11` | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/pheuangvichith/waste-simulator/blob/main/notebooks/05_entropy_and_stochastic_math.ipynb) |

---

## Repository Structure & Team Handoff

| Path | Role | Link |
|---|---|---|
| `ds-pipeline/` | **Primary `v2.2.0` dynamic physics engine** ([waste_model/](ds-pipeline/waste_model/), [MODEL_CARD_V2.md](ds-pipeline/waste_model/MODEL_CARD_V2.md)), legacy `v1.7` empirical scripts (`02_–08_`), raw/processed/exports data & NASA POWER / Climate TRACE / Eurostat caches | [Data Map](ds-pipeline/data/README.md) · [MODEL_CARD_V2.md](ds-pipeline/waste_model/MODEL_CARD_V2.md) · [02_train_and_export.py](ds-pipeline/scripts/02_train_and_export.py) · [07_scientific_hardening.py](ds-pipeline/scripts/07_scientific_hardening.py) |
| `notebooks/` | 8 multi-cell Google Colab / Jupyter notebooks (`00_`–`07_`) with Open in Colab badges, mirroring the pipeline scripts step by step | [`notebooks/`](notebooks/) · [02_train_and_export.ipynb](notebooks/02_train_and_export.ipynb) · [06_run_geo_climate_engine.ipynb](notebooks/06_run_geo_climate_engine.ipynb) |
| `web-simulator/` | **v2.2.0 Policy Decision Support app** (React 19, TypeScript, Tailwind CSS v4, ECharts, MapLibre GL), with the verified physics bundle and backward-compatible `v1.7` reference artifacts | [DESIGN_SYSTEM.md](web-simulator/DESIGN_SYSTEM.md) · [AGENTS.md](web-simulator/AGENTS.md) · [WEB_HANDOFF_SPEC.md](web-simulator/WEB_HANDOFF_SPEC.md) · [model_artifacts.schema.json](web-simulator/model_artifacts.schema.json) · [v2_model_bundle.json](web-simulator/src/data/v2_model_bundle.json) |
| `presentation-assets/` | 13 high-resolution (`300 DPI`) PNG charts (`charts/`) & verified numerical pitch reference | [`charts/`](presentation-assets/charts/) · [summary_report.md](presentation-assets/summary_report.md) · [story_and_methodology_plain.md](presentation-assets/story_and_methodology_plain.md) |
| `docs/` | Master plan, progress checkpoint & 6 technical phase reports (`reports/`) | [PROJECT_PLAN.md](docs/PROJECT_PLAN.md) · [PROGRESS.md](docs/PROGRESS.md) · [`reports/`](docs/reports/) · [MODEL_CARD.md](MODEL_CARD.md) |
| `tests/` | Automated data manifest SHA-256, JSON schema, IPCC FOD, geo-engine & Node JS parity tests | [tests/](tests/test_models_and_ipcc_physics.py) |
| `Makefile` | Portable reproducible CLI targets (`test`, `run-offline`, `run-all`, `bundle`, `clean`) | [Makefile](Makefile) |

### Policy Decision Support app

The nine pages use three visual zones. The **Bold Editorial Overview** pairs a
live landfill-overflow verdict with a scenario scoreboard. **Modern Analytics**
covers the Scenario Simulator, Risk & Uncertainty, Air Pollution, Reports &
Export, Vientiane City, Country Profile, and Data & Model. The **Dark
Geospatial Benchmark** maps all 126 national validation records and presents the
10-city stress test alongside the EDGAR comparison scatter plot.

Switch between Lao, English, and Thai with **LA / EN / TH**. Share links retain
the selected area, policy, and language. **Custom CSV** runs the same physics on
local inputs, with optional low, mid, and high waste volumes. Reports support
CSV, JSON, and print/PDF.

---

## Reproducing the Pipeline & Automated Tests

Large raw downloaded `.xlsx` / `.zip` archives are excluded from Git via [`.gitignore`](.gitignore) and fetched reproducibly from public World Bank / EU EDGAR sources with SHA-256 verification.

### 1. Instant Offline Verification & Core Re-Run *(works immediately after `git clone`, no large raw downloads needed)*

```bash
python3 -m venv ds-pipeline/.venv
# Cross-version tested bounds (Python 3.12-3.14); or requirements-lock-py314.txt for exact Python 3.14.10 pins
ds-pipeline/.venv/bin/pip install -r ds-pipeline/requirements.txt -c ds-pipeline/requirements-constraints.txt

# Run full automated verification suite immediately offline (requires Node.js on PATH for JS-Python parity test)
make test

# Run Primary v2.2.0 Closed-Loop Dynamic Model + 126-country validation + Lao triangulation + 10 global cities
make run-v2

# Export v2.2.0 Web Data Bundle and launch the Policy Decision Support app
ds-pipeline/.venv/bin/python ds-pipeline/scripts/09_export_v2_web_bundle.py
cd web-simulator && npm install && npm run dev

# Re-run legacy v1.7 empirical modeling, stress tests, geo-climate engine, hardening & team bundle
make run-offline

# Or build only the reproducible team handoff directory & zip (ds-pipeline/scripts/08_export_handoff_bundle.py)
make bundle
```

Equivalent explicit Python invocations (`PY=ds-pipeline/.venv/bin/python`):

```bash
PY=ds-pipeline/.venv/bin/python
$PY -m unittest discover -s tests -v
$PY ds-pipeline/scripts/02_train_and_export.py
$PY ds-pipeline/scripts/03_stress_test_volatility.py
$PY ds-pipeline/scripts/06_run_geo_climate_engine.py
$PY ds-pipeline/scripts/07_scientific_hardening.py
$PY ds-pipeline/scripts/08_export_handoff_bundle.py
```

### 2. Full Raw Data Rebuild from World Bank & EU EDGAR *(~300 MB download)*

Required only when regenerating [`clean_merged_dataset.csv`](ds-pipeline/data/processed/clean_merged_dataset.csv) or [`10_` / `11_` Entropy & SDE](ds-pipeline/scripts/05_entropy_and_stochastic_math.py) directly from raw archives (`01_data_gate_audit.py`, `01_prepare_data.py`, and `05_entropy_and_stochastic_math.py` exit cleanly with code `2` and instructions if raw archives are not yet downloaded):

```bash
# End-to-end rebuild (00_fetch_raw_data.py through 08_export_handoff_bundle.py)
make run-all

# Or run individual raw acquisition (`--force-download` enforces pinned SHA-256; `--refresh-manifest` shows diffs before updating) / audit / prep:
PY=ds-pipeline/.venv/bin/python
$PY ds-pipeline/scripts/00_fetch_raw_data.py --force-download
$PY ds-pipeline/scripts/01_data_gate_audit.py
$PY ds-pipeline/scripts/01_prepare_data.py
$PY ds-pipeline/scripts/05_entropy_and_stochastic_math.py
```

---

## Scientific Boundaries & Honest Disclaimers

1. **Wastewater (`4.D`) Excluded:** All GHG targets strictly measure Solid Waste (`4.A + 4.B + 4.C`), avoiding `4.D Wastewater` (`78.18%` of Laos's headline waste GHG in 2018; `77.1%` 2017–2019 mean).
2. **PM2.5 Air Layer (`Wiedinmyer 2014 / IPCC`):** Raw cross-country EDGAR `4.C` PM2.5 regression (`N = 78` observed countries) failed out-of-sample CV (`R² = -0.2097`) because clean WTE incinerators and open dumping share code `4.C`. Open-burning smoke (`PM2.5`, `PM10`, `BC`, `CO`) therefore uses bottom-up physical emission factors (`9.8 kg PM2.5/t burned`), which run `~5.25×` higher globally than national EDGAR `4.C` totals across peers.
3. **Policy Scenario Assumptions & Proxies:** `pct_open_burn`, the `65% Ridge / 35% FOD` blend, the `2.0×` dry-season smoke multiplier, and SDE sub-national diffusion (`2.3%/yr`) are literature-grounded engineering proxies exposed cleanly in the simulator and transparency documentation rather than direct ambient (`µg/m³`) dispersion sensors.
