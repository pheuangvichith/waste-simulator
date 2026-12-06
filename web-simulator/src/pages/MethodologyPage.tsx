export function MethodologyPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-slate-200 pb-4">
        <div className="text-xs text-slate-500">
          Benchmarking &amp; Rigor · v2.2.0 Physics Specification &amp; Guardrail Invariants
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
          Model Methodology &amp; Engineering Guardrails
        </h1>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          1. Closed-Loop Mass Balance Invariant
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Every annual timestep strictly conserves 100.0% of generated municipal solid waste across mutually exclusive end-of-life fates via <span className="font-mono text-slate-800">allocateWasteMass()</span>:
        </p>
        <div className="rounded-md bg-slate-50 border border-slate-200 px-4 py-3 font-mono text-xs text-slate-800 overflow-x-auto">
          M_total(t) = M_landfill(t) + M_wte(t) + M_recycled(t) + M_animal_feed(t) + M_composted_AD(t) + M_open_burn(t) + M_open_dump(t) + M_aerobic_scattered(t)
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          When user-defined recycling and composting targets approach formal collection coverage, <span className="font-mono text-slate-900">evaluateGuardrails()</span> emits a live <span className="font-mono text-slate-900">MASS_CONSTRAINT</span> warning, while the allocator prevents negative residual or uncollected mass. KM32 tracks remaining baseline capacity (<span className="font-mono text-slate-800">1.05 Mt</span>) plus optional Phase-2 sanitary expansion.
        </p>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          2. IPCC 7-Fraction First-Order Decay (FOD) &amp; GWP100 Basis
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Methane generation follows the IPCC 2006 / 2019 Refinement Volume 5 Tier-2 FOD model across 7 waste fractions (<span className="font-mono text-slate-800">food</span>, <span className="font-mono text-slate-800">garden</span>, <span className="font-mono text-slate-800">paper</span>, <span className="font-mono text-slate-800">wood</span>, <span className="font-mono text-slate-800">textiles</span>, <span className="font-mono text-slate-800">plastic</span>, <span className="font-mono text-slate-800">other_inert</span>) with a 100-year piecewise spin-up:
        </p>
        <div className="rounded-md bg-slate-50 border border-slate-200 px-4 py-3 font-mono text-xs text-slate-800 space-y-1 overflow-x-auto">
          <div>DDOCm_decayed,i(t) = DDOCm_pool,i(t−1) · (1 − e^(−k_i(MAT, MAP)))</div>
          <div>CH4_net(t) = Σ_i [CH4_gen,i(t) · MCF] · (1 − R_LFG) · (1 − OX_cover)</div>
          <div>GWP100(CH4): AR5 = 28 (default) · AR6 non-fossil = 25.3 (Expert Lab toggle)</div>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Climate-zoned decay rates <span className="font-mono text-slate-800">k_i</span> are selected from <span className="font-mono text-slate-800">IPCC_K_RATES</span> using mean annual temperature (<span className="font-mono text-slate-800">MAT = 26.8 °C</span>) and precipitation (<span className="font-mono text-slate-800">MAP = 1,660 mm</span> in Vientiane, <span className="font-mono text-slate-800">tropical_wet</span>). Methane Correction Factors follow <span className="font-mono text-slate-800">MCF = 1.0</span> (managed deep anaerobic), <span className="font-mono text-slate-800">0.8</span> (unmanaged deep), and <span className="font-mono text-slate-800">0.4</span> (unmanaged shallow) — capturing the MCF Trap when sanitary cells lack LFG recovery.
        </p>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          3. Separated PM2.5 Emission Loading vs. Screening Box Model
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Air quality outputs strictly separate emission inventory mass flux from ambient screening concentration:
        </p>
        <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1.5 leading-relaxed">
          <li>
            <strong className="text-slate-900">Track A — Emission Loading (t PM2.5/yr):</strong> Uses Wiedinmyer et al. (2014) dry-basis open-burning factors spanning <span className="font-mono text-slate-800">7.0–25.0 kg PM2.5/t</span> (flaming to damp smoldering around base <span className="font-mono text-slate-800">9.8 kg/t dry</span>; co-emitted Black Carbon <span className="font-mono text-slate-800">0.65 kg/t dry</span>) plus controlled WtE stack emissions (<span className="font-mono text-slate-800">0.02 kg PM2.5/t wet</span>).
          </li>
          <li>
            <strong className="text-slate-900">Track B — Screening-Level Box Model (µg/m³):</strong> Computes basin increment via <span className="font-mono text-slate-800">ΔC = (Q_flux · √A) / VC</span> across Vientiane Capital Prefecture (<span className="font-mono text-slate-800">A = 3,920 km²</span>, <span className="font-mono text-slate-800">√A = 62.61 km</span>), with annual harmonic ventilation <span className="font-mono text-slate-800">VC = 1,512 m²/s</span> and dry-season stagnation <span className="font-mono text-slate-800">VC = 830 m²/s</span> amplified by a <span className="font-mono text-slate-800">1.8×</span> dry-season burn intensity multiplier.
          </li>
        </ul>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          4. Zero-Fit Cross-Country Validation &amp; Offline Cartography
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Across all 126 countries in <span className="font-mono text-slate-800">v2_model_bundle.json</span> with zero statistical parameter fitting, the IPCC Tier-2 FOD physics engine achieves <span className="font-mono text-slate-800">R²(log1p) = 0.7776</span>, Pearson <span className="font-mono text-slate-800">r = 0.887</span>, and <span className="font-mono text-slate-800">MedAPE = 42.88%</span> against EDGAR inventories (excluding IPCC 4.D wastewater). Spatial maps render from bundled offline GeoJSON polygons projected into SVG with strict pairwise null checks displaying <span className="font-mono text-slate-800">N/A</span> for unreported municipal metrics.
        </p>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">5. Vientiane Policy Lab</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Policy Lab runs the Vientiane Waste &amp; Emission Policy Simulator using <span className="font-mono text-slate-800">v2.2.0</span> scenarios (Field 2024 vs WB 2015 baselines) and reports greenhouse gas intensity in <span className="font-mono text-slate-800">t CO₂e/km²/yr</span>, while the main workspace reports annual totals in <span className="font-mono text-slate-800">kt CO₂e/yr</span> for Vientiane and <span className="font-mono text-slate-800">Mt CO₂e/yr</span> for Global Aggregate.
        </p>
      </section>
    </div>
  );
}
