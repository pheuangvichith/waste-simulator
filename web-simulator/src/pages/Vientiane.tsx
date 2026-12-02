import { useMemo, useState } from "react";
import Chart from "../workspace/Chart.tsx";
import type { PageProps } from "../workspace/types.ts";
import { cityNames, localize, scenarioNames } from "../workspace/copy.ts";
import { BASELINE, DEFAULT_CITY, presetResult } from "../workspace/model.ts";

export default function Vientiane({ bundle, lang, setCity, scenarioId }: PageProps) {
  const [id, setId] = useState(DEFAULT_CITY);
  const city = bundle.city_presets[id];
  const t = localize(lang);
  const results = useMemo(() => [BASELINE, scenarioId].filter((key, index, all) => all.indexOf(key) === index)
    .map((key) => ({ key, result: presetResult(bundle, id, key) })), [bundle, id, scenarioId]);
  const last = results.at(-1)!.result.trajectory.at(-1)!;
  return <div className="dashboard-grid">
    <section className="panel">
      <label>{t(["ຂອບເຂດ", "Boundary", "ขอบเขต"])}
        <select value={id} onChange={(event) => setId(event.target.value)}>
          {Object.entries(cityNames).filter(([key]) => key.startsWith("vientiane")).map(([key, copy]) =>
            <option key={key} value={key}>{t(copy)}</option>)}
        </select>
      </label>
      <Chart series={results.map(({ key, result }) => ({ label: t(scenarioNames[key]), trajectory: result.trajectory }))}
        field="total_ghg_t_co2e" unit="t CO₂e/yr" year={t(["ປີ", "Year", "ปี"])} />
    </section>
    <section className="panel">
      <h2>{t(cityNames[id])}</h2><p>{city.area_km2} km² · {city.msw_tons_per_day} t/day</p>
      <dl className="metrics"><dt>Scope 1 · t CO₂e/yr</dt><dd>{last.scope1_ghg_t_co2e.toLocaleString(lang)}</dd>
        <dt>Scope 3 · t CO₂e/yr</dt><dd>{last.scope3_exported_ghg_t_co2e.toLocaleString(lang)}</dd></dl>
      <p className="muted">{city.name}</p>
      <a href="#/simulator" onClick={() => setCity(id)}>{t(["ຈຳລອງ", "Simulate this area", "ทดลองพื้นที่นี้"])} →</a>
    </section>
  </div>;
}
