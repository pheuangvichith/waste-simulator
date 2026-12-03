import { Building2, Satellite } from "lucide-react";
import { useMemo } from "react";
import Chart from "../workspace/Chart.tsx";
import type { PageProps } from "../workspace/types.ts";
import { cityNames, localize, numberLocale, scenarioNames } from "../workspace/copy.ts";
import { BASELINE, DEFAULT_CITY, presetResult } from "../workspace/model.ts";

export default function Vientiane({ bundle, lang, cityId, setCity, scenarioId, routeHref }: PageProps) {
  const id = cityId.startsWith("vientiane") ? cityId : DEFAULT_CITY;
  const city = bundle.city_presets[id];
  const t = localize(lang);
  const number = new Intl.NumberFormat(numberLocale(lang));
  const results = useMemo(() => [BASELINE, scenarioId].filter((key, index, all) => all.indexOf(key) === index)
    .map((key) => ({ key, result: presetResult(bundle, id, key) })), [bundle, id, scenarioId]);
  const last = results.at(-1)!.result.trajectory.at(-1)!;
  const km32 = bundle.triangulation_lao.vientiane_asset_46013692;
  const bauOverflowYr = results[0].result.trajectory.find((pt) => pt.year > 0 && pt.overflow_tons_yr > 0)?.year ?? null;
  return <>
    <div className="dashboard-grid">
      <section className="panel">
        <label>{t(["ຂອບເຂດ", "Boundary", "ขอบเขต"])}
          <select value={id} onChange={(event) => setCity(event.target.value)}>
            {Object.entries(cityNames).filter(([key]) => key.startsWith("vientiane")).map(([key, copy]) =>
              <option key={key} value={key}>{t(copy)}</option>)}
          </select>
        </label>
        <Chart series={results.map(({ key, result }) => ({ label: t(scenarioNames[key]), trajectory: result.trajectory }))}
          field="total_ghg_t_co2e" unit="t CO₂e/yr" lang={lang} year={t(["ປີ", "Year", "ปี"])}
          markers={bauOverflowYr !== null ? [{ year: bauOverflowYr, label: t([`ປີ ${bauOverflowYr}: KM32 ເຕັມ`, `Yr ${bauOverflowYr}: KM32 Full`, `ปี ${bauOverflowYr}: KM32 เต็ม`]), color: "#ad6a17" }] : undefined} />
      </section>
      <section className="panel">
        <h2 className="section-icon"><Building2 size={20} aria-hidden="true" />{t(cityNames[id])}</h2>
        <p>{number.format(city.area_km2)} km² · {number.format(city.msw_tons_per_day)} t/day</p>
        <div className="pill-row">
          <span className="source-pill">{t(["ຄວາມຈຸ KM32 ທີ່ເຫຼືອ", "KM32 remaining cap", "ความจุ KM32 คงเหลือ"])}: {city.landfill_remaining_capacity_tons != null ? `${(city.landfill_remaining_capacity_tons / 1e6).toFixed(2)} Mt` : "—"}</span>
          {bauOverflowYr !== null && <span className="source-pill csv">{t(["BAU ລົ້ນປີ", "BAU overflow", "BAU ล้นปี"])}: {bauOverflowYr}</span>}
        </div>
        <dl className="metrics"><dt>Scope 1 · t CO₂e/yr</dt><dd>{number.format(last.scope1_ghg_t_co2e)}</dd>
          <dt>Scope 3 · t CO₂e/yr</dt><dd>{number.format(last.scope3_exported_ghg_t_co2e)}</dd></dl>
        <a href={id === cityId ? routeHref("/simulator") : `#/simulator?${new URLSearchParams({ city: id, policy: scenarioId, lang })}`}>{t(["ຈຳລອງພື້ນທີ່ນີ້", "Simulate this area", "ทดลองพื้นที่นี้"])} →</a>
      </section>
    </div>
    {km32 && <section className="panel">
      <h2 className="section-icon"><Satellite size={20} aria-hidden="true" />{t(["ຂໍ້ມູນດາວທຽມ Climate TRACE (KM32)", "Climate TRACE v6 Satellite Asset (KM32)", "ข้อมูลดาวเทียม Climate TRACE v6 (KM32)"])}</h2>
      <p className="muted">{t(["ສະຖານທີ່", "Asset", "สถานที่"])} #{km32.id} · {km32.name} · {number.format(km32.detected_area_m2)} m² · {number.format(km32.emissions_co2e_100yr_t_yr)} t CO₂e/yr ({t([`ສະຖານທີ່ໃນລາວ ${bundle.triangulation_lao.n_dumpsite_assets} ແຫ່ງ`, `${bundle.triangulation_lao.n_dumpsite_assets} Lao assets`, `สถานที่ในลาว ${bundle.triangulation_lao.n_dumpsite_assets} แห่ง`])})</p>
      <p className="muted mt-2">{t([
        "ພື້ນທີ່ທີ່ດາວທຽມກວດພົບຄອບຄຸມພຽງບາງສ່ວນຂອງ KM32.",
        "The detected satellite footprint covers part of the KM32 site.",
        "พื้นที่ที่ตรวจพบจากดาวเทียมครอบคลุมพื้นที่ KM32 เพียงบางส่วน",
      ])}</p>
      <details><summary>{t(["ຂໍ້ມູນຈາກແຫຼ່ງຕົ້ນສະບັບ", "Source record", "ข้อมูลจากแหล่งต้นฉบับ"])}</summary>
        <p lang="en">{km32.coverage_note}</p>
      </details>
    </section>}
  </>;
}
