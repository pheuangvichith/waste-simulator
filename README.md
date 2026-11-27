# Cross-Regional Waste Density & Waste-Sector Emission Simulator

> **SIC Center 2026 — *"Innovation for Better Society"* (Lao PDR)**  
> เครื่องจำลองความหนาแน่นขยะและการปล่อยก๊าซเรือนกระจก + ฝุ่นควันจากการเผาขยะระดับพื้นที่ (`kg/km²/day` → `t CO₂e/km²/yr` & `kg PM2.5/km²/yr`) สร้างจากข้อมูลเปิดจริง **126 ประเทศทั่วโลก** เพื่อวางแผนนโยบาย 15 ปีสำหรับนครหลวงเวียงจันทน์

---

## Key Verified Results (`v0.8-audit-verified`)

- **100% Real Open Data (`126` Countries × `42` Columns):** Built from **World Bank *What a Waste 2.0*** + **WB Open Data API (2015–2024)** + **EU JRC EDGAR 2025 AR5 GHG (`1970–2024`) & v8.1 Air Pollutant PM2.5 (`1970–2022`)**. Strictly isolates Solid Waste (`IPCC 4.A + 4.B + 4.C`) by stripping out **`4.D Wastewater`** (**78.18%** of Laos waste-sector GHG).
- **Data-Driven Global Tipping Point (`K-Means k=3`):** Establishes **`29.40 t CO₂e/km²/yr`** (Cluster 2 Critical Median, `n=51`) and Early Warning **`17.12`** (P25), with 80% subsample stability `ARI = 0.8029` across `Best-Case` (`JPN, KOR, SGP`), `Transition` (`LAO, KHM, IND`), and `Critical` (`THA, VNM, PHL, IDN`) clusters + 7 WB regions.
- **Validated Statistical GHG Core (`Ridge`, `alpha=2.0`, `log1p`, 5 physical features):**
  - `5×10` Repeated CV `R² (log1p)` = **`0.7761 ± 0.0642`**
  - **Leave-Laos-Out:** Actual `0.6388` vs Predicted `0.6468` (**`1.25%` error**)
  - **Blind Leave-EAS-Out** (holding out all 22 East Asia & Pacific countries): `LORO R² = 0.8892`, Laos prediction error = **`6.84%`**
  - **Out-of-Fold Temporal Drift (`5×10` CV):** `0.7773` (2018) → `0.7453` (2022) → **`0.7292` (2024)**
- **Vientiane 15-Year Projections (`Unified t=0`, 5-Yr Policy Ramp-Up, Mass Balance, Dynamic `c(t)`, 100-Yr FOD Spin-Up):**
  - **Prefecture (`3,920 km²`, `997,000` pop, `162.5 kg/km²/day`):** **BAU breaches `29.40` in `3.94 yrs`** (`45.60 t CO₂e/km²/yr` at Yr 15, `46.08` with FOD legacy), whereas **Policy Action** delays breach to **`13.71 yrs`** (**`+9.77 yrs` bought back**), avoiding **`570,909 t CO₂e`** (`~8,274 cars/yr`), **`9,305.0 t PM2.5`**, and **`1,671,998 t`** uncollected waste over 15 years.
  - **4-District Urban Core (`348 km²`, `380,000` pop, `697.65 kg/km²/day`):** Already at **`84.39 t CO₂e/km²/yr`** at `Year 0` (`154.24` by Yr 15 under BAU); Policy Action avoids **`170,844 t CO₂e`** (`~2,476 cars/yr`) and **`3,546.5 t PM2.5`**.
- **Optional Advanced Appendix Modules:**
  - **Entropy & Field-Calibrated Jump-Diffusion + OU SDE (`5,000` paths × `180` months):** Calibrated on real `1995–2024` ASEAN EDGAR returns (`LAO` modern drift `+6.14%/yr`, Hurst `0.9579`); Low Policy unconditional P50 crossing = **`12.67y`** (`S(5y) = 99.24%` vs BAU `16.90%`).
  - **Portable Geo-Climate Engine (`geo-climate-v1`):** Invariant `Core_5` Ridge + 6-trait IPCC Table 3.3 climate/city adapter verified across `10` global cities (`Vientiane`, `Bangkok`, `Hanoi`, `Seattle`, `Berlin`, `Stockholm`, `Moscow`, `Kemerovo Siberia`, `Yokohama`) and `126/126` countries.

---

## Visual Highlights

![Vientiane 15-Year v2 Simulation](presentation-assets/05_vientiane_3level_projection.png)
![Cross-Regional Benchmarks and Social Co-Benefits](presentation-assets/09_cross_regional_and_social_impact.png)

---

## Repository Structure & Team Handoff

| Path | Role | Link |
|---|---|---|
| `ds-pipeline/` | Data acquisition, audit gate, modeling, stress tests, entropy/SDE & geo-climate engine | [02_train_and_export.py](ds-pipeline/scripts/02_train_and_export.py) · [geo_waste_engine.py](ds-pipeline/engine/geo_waste_engine.py) |
| `web-simulator/` | 100% client-side offline web data contract & JS math spec (`17` keys + `10` global city presets) | [WEB_HANDOFF_SPEC.md](web-simulator/WEB_HANDOFF_SPEC.md) · [model_artifacts.json](web-simulator/src/data/model_artifacts.json) · [geo_engine_presets.json](web-simulator/src/data/geo_engine_presets.json) |
| `presentation-assets/` | 12 high-resolution (`300 DPI`) PNG charts & verified numerical pitch reference | [summary_report.md](presentation-assets/summary_report.md) · [story_and_methodology_plain.md](presentation-assets/story_and_methodology_plain.md) |
| Root Docs | Master specification & project milestone checkpoint | [PROJECT_PLAN.md](PROJECT_PLAN.md) · [PROGRESS.md](PROGRESS.md) |

---

## Reproducing the Pipeline from Scratch

Large raw downloaded `.xlsx` / `.zip` archives are excluded from Git via [`.gitignore`](.gitignore) and fetched reproducibly from public World Bank / EU EDGAR sources with SHA-256 verification:

```bash
python3 -m venv ds-pipeline/.venv
ds-pipeline/.venv/bin/pip install -r ds-pipeline/requirements.txt

PY=ds-pipeline/.venv/bin/python
$PY ds-pipeline/scripts/00_fetch_raw_data.py
$PY ds-pipeline/scripts/01_data_gate_audit.py
$PY ds-pipeline/scripts/01_prepare_data.py
$PY ds-pipeline/scripts/02_train_and_export.py
$PY ds-pipeline/scripts/03_stress_test_volatility.py
$PY ds-pipeline/scripts/05_entropy_and_stochastic_math.py
$PY ds-pipeline/scripts/06_run_geo_climate_engine.py
$PY ds-pipeline/scripts/04_export_handoff_bundle.py
```

---

## Scientific Boundaries & Honest Disclaimers

1. **Wastewater (`4.D`) Excluded:** All GHG targets strictly measure Solid Waste (`4.A + 4.B + 4.C`), avoiding `4.D Wastewater` (`78.18%` of Laos's headline waste GHG).
2. **PM2.5 Air Layer (`Wiedinmyer 2014 / IPCC`):** Raw cross-country EDGAR `4.C` PM2.5 regression failed out-of-sample CV (`R² = -0.1362`) because clean WTE incinerators and open dumping share code `4.C`. Open-burning smoke (`PM2.5`, `PM10`, `BC`, `CO`) therefore uses bottom-up physical emission factors (`9.8 kg PM2.5/t burned`), which run `~5.25×` higher globally than national EDGAR `4.C` totals across peers.
3. **Policy Scenario Assumptions & Proxies:** `pct_open_burn`, the `65% Ridge / 35% FOD` blend, the `2.0×` dry-season smoke multiplier, and SDE sub-national diffusion (`2.3%/yr`) are literature-grounded engineering proxies exposed cleanly in the simulator and transparency documentation rather than direct ambient (`µg/m³`) dispersion sensors.
