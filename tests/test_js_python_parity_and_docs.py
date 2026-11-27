import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestJSParityAndDocs(unittest.TestCase):
    def test_node_js_client_parity_matches_python_artifacts(self) -> None:
        js_code = r"""
const fs = require('fs');
const artifacts = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
const cfg = artifacts.legacy_decay_config;
const efs = artifacts.air_pollutants_ef;

function enforceMassBalance(state) {
  let od = Math.min(Math.max(state.pct_open_dump, 0), 1);
  let lf = Math.min(Math.max(state.pct_landfill, 0), 1);
  let ctrl = Math.min(Math.max(state.pct_controlled, 0), 1);
  const sum = od + lf + ctrl;
  if (sum > 1.0) { const s = 1.0 / sum; od *= s; lf *= s; ctrl *= s; }
  return {
    collection_rate: Math.min(Math.max(state.collection_rate, 0), 1),
    pct_open_dump: od, pct_landfill: lf, pct_controlled: ctrl,
    pct_open_burn: Math.min(Math.max(state.pct_open_burn, 0), 0.85),
  };
}
function predictRidgeSingle(model, feats) {
  let z = model.intercept;
  for (const f of model.features) {
    z += model.coefficients[f] * ((feats[f] - model.scaler_mean[f]) / model.scaler_std[f]);
  }
  return Math.max(Math.expm1(z), 0);
}
function simulateV2Trajectory({baseWasteDensity, baseState, targetState, growthRate, perCapitaGrowth, rampYears=5, years=15, histGrowthRate=0.035}) {
  const kFast = Math.LN2 / cfg.half_life_fast_yrs;
  const kSlow = Math.LN2 / cfg.half_life_slow_yrs;
  const decayFast = 1 - Math.exp(-kFast), decaySlow = 1 - Math.exp(-kSlow);
  const keepFast = Math.exp(-kFast), keepSlow = Math.exp(-kSlow);
  const spinUpYears = cfg.spin_up_years ?? 100;
  const disposalBase = Math.min(baseState.pct_landfill + baseState.pct_open_dump, 1.0);
  let stockFast = 0, stockSlow = 0;
  for (let u = -spinUpYears; u <= -1; u++) {
    const wdU = baseWasteDensity * Math.pow(1 + histGrowthRate, u);
    const dU = (365 * wdU * disposalBase) / 1000;
    stockFast = stockFast * keepFast + dU * cfg.organic_fast_share;
    stockSlow = stockSlow * keepSlow + dU * cfg.paper_slow_share;
  }
  let cumUncollected = 0, cumGhg = 0, cumPm25 = 0, flux0 = null, ghg0 = null;
  const trajectory = [];
  for (let t = 0; t <= years; t++) {
    const a = rampYears > 0 ? Math.min(t / rampYears, 1.0) : 1.0;
    const st = enforceMassBalance({
      collection_rate: baseState.collection_rate + a * (targetState.collection_rate - baseState.collection_rate),
      pct_open_dump: baseState.pct_open_dump + a * (targetState.pct_open_dump - baseState.pct_open_dump),
      pct_landfill: baseState.pct_landfill + a * (targetState.pct_landfill - baseState.pct_landfill),
      pct_controlled: baseState.pct_controlled + a * (targetState.pct_controlled - baseState.pct_controlled),
      pct_open_burn: baseState.pct_open_burn + a * (targetState.pct_open_burn - baseState.pct_open_burn),
    });
    const wd = baseWasteDensity * Math.pow(1 + growthRate, t) * Math.pow(1 + perCapitaGrowth, t);
    const wNet = wd * (1 - st.collection_rate);
    cumUncollected += (365 * wNet) / 1000;
    const dT = (365 * wd * Math.min(st.pct_landfill + st.pct_open_dump, 1.0)) / 1000;
    stockFast = stockFast * keepFast + dT * cfg.organic_fast_share;
    stockSlow = stockSlow * keepSlow + dT * cfg.paper_slow_share;
    const decayFlux = stockFast * decayFast + stockSlow * decaySlow;
    if (flux0 === null) flux0 = Math.max(decayFlux, 1e-9);
    const legacyIdx = decayFlux / flux0;
    const ghgRidge = predictRidgeSingle(artifacts.selected_model, {
      log_waste_density: Math.log1p(wd), pct_open_dump: st.pct_open_dump, pct_landfill: st.pct_landfill,
      pct_controlled: st.pct_controlled, collection_rate: st.collection_rate,
    });
    if (ghg0 === null) ghg0 = ghgRidge;
    const ghgLegacy = cfg.ridge_equilibrium_weight * ghgRidge + cfg.fod_legacy_weight * (ghg0 * legacyIdx);
    cumGhg += ghgLegacy;
    const burned = 365 * wd * st.pct_open_burn;
    const pm25 = burned * efs.kg_per_kg_burned.pm25;
    cumPm25 += pm25;
    trajectory.push({
      year: t, waste_density: wd, uncollected_waste_density: wNet,
      cumulative_uncollected_tons_km2: cumUncollected, legacy_stock_tons_km2: stockFast + stockSlow,
      legacy_decay_index: legacyIdx, emission: ghgRidge, emission_with_legacy: ghgLegacy,
      cumulative_ghg_t_km2: cumGhg, pm25_kg_km2_yr: pm25,
      pm25_dry_season_rate_kg_km2_yr: pm25 * efs.dry_season_peak_multiplier,
      pm10_kg_km2_yr: burned * efs.kg_per_kg_burned.pm10,
      bc_kg_km2_yr: burned * efs.kg_per_kg_burned.bc,
      co_kg_km2_yr: burned * efs.kg_per_kg_burned.co,
      cumulative_pm25_kg_km2: cumPm25, collection_rate: st.collection_rate,
      pct_open_burn: st.pct_open_burn, pct_controlled: st.pct_controlled,
    });
  }
  return trajectory;
}
const baseState = artifacts.vientiane_baseline;
for (const vk of ['prefecture', 'urban_core']) {
  const vp = artifacts.vientiane_spatial_presets[vk];
  for (const sk of ['low', 'mid', 'high']) {
    const sc = artifacts.scenarios_presets[sk];
    const jsT = simulateV2Trajectory({
      baseWasteDensity: vp.base_waste_density_kg_km2_day, baseState, targetState: sc,
      growthRate: sc.growth_rate, perCapitaGrowth: sc.per_capita_growth, rampYears: sc.ramp_years,
    });
    const pyT = vp.scenario_projections[sk].trajectory;
    for (let i = 0; i < 16; i++) {
      for (const k of Object.keys(jsT[i])) {
        if (Math.abs(jsT[i][k] - pyT[i][k]) > 0.005) {
          throw new Error('Parity mismatch: ' + vk + '/' + sk + ' yr=' + i + ' ' + k);
        }
      }
    }
  }
  const lowT = simulateV2Trajectory({baseWasteDensity: vp.base_waste_density_kg_km2_day, baseState, targetState: artifacts.scenarios_presets.low, growthRate: artifacts.scenarios_presets.low.growth_rate, perCapitaGrowth: artifacts.scenarios_presets.low.per_capita_growth});
  const midT = simulateV2Trajectory({baseWasteDensity: vp.base_waste_density_kg_km2_day, baseState, targetState: artifacts.scenarios_presets.mid, growthRate: artifacts.scenarios_presets.mid.growth_rate, perCapitaGrowth: artifacts.scenarios_presets.mid.per_capita_growth});
  const ghgAv = (midT[15].cumulative_ghg_t_km2 - lowT[15].cumulative_ghg_t_km2) * vp.area_km2;
  const pyAv = artifacts.social_impact_comparison[vk].ghg_avoided_15yr_tons;
  if (Math.abs(ghgAv - pyAv) / pyAv * 100 > 0.01) {
    throw new Error('Social co-benefit tolerance exceeded for ' + vk);
  }
}
"""
        artifacts_path = str(ROOT / "web-simulator" / "src" / "data" / "model_artifacts.json")
        res = subprocess.run(["node", "-e", js_code, artifacts_path], capture_output=True, text=True, check=False)
        self.assertEqual(res.returncode, 0, msg=f"Node parity failed: {res.stderr}")

    def test_markdown_links_and_no_license_or_personal_paths(self) -> None:
        self.assertFalse((ROOT / "LICENSE").exists(), "LICENSE must not exist before competition concludes")
        doc_paths = [
            ROOT / "README.md",
            ROOT / "MODEL_CARD.md",
            ROOT / "PROJECT_PLAN.md",
            ROOT / "PROGRESS.md",
            ROOT / "presentation-assets" / "summary_report.md",
            ROOT / "presentation-assets" / "story_and_methodology_plain.md",
            ROOT / "web-simulator" / "WEB_HANDOFF_SPEC.md",
        ]
        for p in doc_paths:
            txt = p.read_text(encoding="utf-8")
            self.assertFalse(re.search(r"/(?:home|Users)/[a-zA-Z0-9._-]+/", txt), f"Personal home path leaked in {p.name}")
            for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", txt):
                if target.startswith(("http://", "https://", "#")):
                    continue
                resolved = (p.parent / target.split("#", 1)[0]).resolve()
                self.assertTrue(resolved.exists(), f"Broken link in {p.name}: {target}")

        bundle_dir = ROOT / "handoff-bundle"
        if bundle_dir.exists():
            for md in bundle_dir.rglob("*.md"):
                for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", md.read_text(encoding="utf-8")):
                    if target.startswith(("http://", "https://", "#")):
                        continue
                    resolved = (md.parent / target.split("#", 1)[0]).resolve()
                    self.assertTrue(resolved.exists(), f"Broken bundle link in {md.relative_to(bundle_dir)}: {target}")


if __name__ == "__main__":
    unittest.main()
