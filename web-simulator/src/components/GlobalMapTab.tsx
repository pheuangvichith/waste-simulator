import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, MapPin, WifiOff } from "lucide-react";
import { classifyIpccClimate, fetchNasaPowerClimate } from "../engine/v2/climate.ts";
import { WasteDynamicModel } from "../engine/v2/dynamics.ts";
import type {
  CityProfile,
  ClimateProfile,
  GwpProfile,
  PolicyScenario,
  V2ModelBundle,
} from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { TRANSLATIONS } from "../i18n/translations.ts";

interface GlobalMapTabProps {
  bundle: V2ModelBundle;
  activeCity: CityProfile;
  activeScenario: PolicyScenario;
  gwpProfile: GwpProfile;
  lang: Lang;
}

export function GlobalMapTab({
  bundle,
  activeCity,
  activeScenario,
  gwpProfile,
  lang,
}: GlobalMapTabProps) {
  const t = TRANSLATIONS[lang];
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapObjRef = useRef<maplibregl.Map | null>(null);

  const [mapError, setMapError] = useState<string | null>(null);
  const [latInput, setLatInput] = useState("17.9757");
  const [lonInput, setLonInput] = useState("102.6331");
  const [loadingClimate, setLoadingClimate] = useState(false);
  const [climateErr, setClimateErr] = useState<string | null>(null);
  const [relocatedClimate, setRelocatedClimate] = useState<ClimateProfile | null>(null);
  const [sortKey, setSortKey] = useState<"bau_yr15_ghg_t_km2_yr" | "bau_t_co2e_per_t_msw" | "bau_yr15_dry_peak_dc_ug_m3">("bau_yr15_ghg_t_km2_yr");

  const runFetchClimate = async (lat: number, lon: number, label?: string) => {
    setLatInput(lat.toFixed(4));
    setLonInput(lon.toFixed(4));
    setLoadingClimate(true);
    setClimateErr(null);
    try {
      const prof = await fetchNasaPowerClimate(lat, lon, label);
      setRelocatedClimate(prof);
    } catch (err) {
      setClimateErr(err instanceof Error ? err.message : "Failed to fetch NASA POWER");
    } finally {
      setLoadingClimate(false);
    }
  };

  useEffect(() => {
    const el = mapDivRef.current;
    if (!el || mapObjRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el,
        style: "https://tiles.openfreemap.org/styles/positron",
        center: [102.6331, 17.9757],
        zoom: 4.5,
      });
      mapObjRef.current = map;

      map.on("error", () => {
        setMapError("Vector map tiles unreachable offline — comparison table and lat/lon NASA POWER form remain active.");
      });

      map.on("load", () => {
        for (const c of bundle.global_10_cities.cities) {
          const marker = new maplibregl.Marker({ color: "#1E40AF" })
            .setLngLat([c.lon, c.lat])
            .setPopup(
              new maplibregl.Popup({ offset: 18 }).setHTML(
                `<div style="font-size:12px"><strong>${c.city_id.toUpperCase()}</strong> (${c.ipcc_zone})<br/>BAU Yr15: ${c.bau_yr15_ghg_t_km2_yr} t/km²/yr<br/>DryPeak ΔC: ${c.bau_yr15_dry_peak_dc_ug_m3} µg/m³</div>`,
              ),
            )
            .addTo(map);
          marker.getElement().addEventListener("click", (ev) => {
            ev.stopPropagation();
            void runFetchClimate(c.lat, c.lon, `${c.city_id} (${c.lat.toFixed(2)}, ${c.lon.toFixed(2)})`);
          });
        }

        for (const d of bundle.triangulation_lao.dumpsite_points) {
          if (d.lat === null || d.lon === null) continue;
          new maplibregl.Marker({ color: d.id === 46013692 ? "#DC2626" : "#D97706", scale: 0.78 })
            .setLngLat([d.lon, d.lat])
            .setPopup(
              new maplibregl.Popup({ offset: 14 }).setHTML(
                `<div style="font-size:11px"><strong>Climate TRACE ID ${d.id}</strong><br/>${d.name}<br/>Avg CO₂e: ${d.emissions_co2e_100yr_t_yr.toLocaleString()} t/yr</div>`,
              ),
            )
            .addTo(map);
        }
      });

      map.on("click", (e) => {
        void runFetchClimate(e.lngLat.lat, e.lngLat.lng);
      });
    } catch {
      setMapError("WebGL/MapLibre unavailable in this browser context.");
    }

    return () => {
      mapObjRef.current?.remove();
      mapObjRef.current = null;
    };
  }, [bundle]);

  const model = new WasteDynamicModel(gwpProfile, 100, "piecewise");
  const baseOut = model.simulate(activeCity, activeScenario, 15);
  const relocatedOut = relocatedClimate
    ? model.simulate({ ...activeCity, climate: relocatedClimate }, activeScenario, 15)
    : null;

  const baseYr15 = baseOut.trajectory[baseOut.trajectory.length - 1];
  const relYr15 = relocatedOut ? relocatedOut.trajectory[relocatedOut.trajectory.length - 1] : null;
  const sortedCities = [...bundle.global_10_cities.cities].sort((a, b) => b[sortKey] - a[sortKey]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#1E3A8A]">{t.mapTitle}</h2>
            <p className="text-xs text-[#475569]">{t.mapClickHint}</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runFetchClimate(Number(latInput), Number(lonInput));
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              aria-label="Latitude"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className="tabular-nums w-24 rounded-lg border border-[#DBEAFE] px-2 py-1 text-xs"
              placeholder="Lat"
            />
            <input
              aria-label="Longitude"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              className="tabular-nums w-24 rounded-lg border border-[#DBEAFE] px-2 py-1 text-xs"
              placeholder="Lon"
            />
            <button
              type="submit"
              disabled={loadingClimate}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-60"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{loadingClimate ? "Fetching..." : t.relocateBtn}</span>
            </button>
          </form>
        </div>

        {mapError && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#D97706]">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{mapError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div
            ref={mapDivRef}
            className="h-[340px] w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#EFF6FF]"
          />

          {/* Relocation Output Panel */}
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[#1E3A8A]">
              <MapPin className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
              <span>Climate Relocation Counterfactual</span>
            </div>
            {climateErr && (
              <div className="rounded bg-[#FEF2F2] px-2.5 py-1.5 text-[#DC2626]">{climateErr}</div>
            )}
            {relocatedClimate && relYr15 ? (
              <div className="space-y-2">
                <div className="rounded-lg border border-[#DBEAFE] bg-white p-2.5">
                  <div className="font-semibold text-[#1E3A8A]">{relocatedClimate.name}</div>
                  <div className="tabular-nums mt-1 text-[#475569]">
                    Zone: <strong>{classifyIpccClimate(relocatedClimate.mat_c, relocatedClimate.map_mm)}</strong> ·
                    MAT {relocatedClimate.mat_c}°C · MAP {relocatedClimate.map_mm} mm/yr · VC_dry{" "}
                    {relocatedClimate.dry_season_vc_harmonic_m2_s} m²/s
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                    <div className="text-[11px] text-[#475569]">Baseline Yr15 GHG</div>
                    <div className="tabular-nums text-base font-bold text-[#0F172A]">
                      {baseYr15.ghg_density_t_km2_yr.toFixed(2)}
                    </div>
                    <div className="tabular-nums text-[11px] text-[#D97706]">
                      DryPeak: {baseYr15.pm25_box_dry_peak_delta_c_ug_m3.toFixed(2)} µg/m³
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5">
                    <div className="text-[11px] text-[#059669]">Relocated Yr15 GHG</div>
                    <div className="tabular-nums text-base font-bold text-[#059669]">
                      {relYr15.ghg_density_t_km2_yr.toFixed(2)}
                    </div>
                    <div className="tabular-nums text-[11px] text-[#D97706]">
                      DryPeak: {relYr15.pm25_box_dry_peak_delta_c_ug_m3.toFixed(2)} µg/m³
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[#475569]">
                Select any global city marker or click anywhere on the map to fetch live NASA POWER MERRA-2 parameters and compare against{" "}
                <strong>{activeCity.name}</strong>.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 10 Global Cities Table */}
      <section className="rounded-xl border border-[#DBEAFE] bg-white p-4 shadow-2xs">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#1E3A8A]">
            Global 10-City Stress Test (Multi-Denominator Benchmarks)
          </h3>
          <div className="flex gap-1 text-xs">
            {(
              [
                { k: "bau_yr15_ghg_t_km2_yr", label: "t/km²/yr" },
                { k: "bau_t_co2e_per_t_msw", label: "t/tMSW" },
                { k: "bau_yr15_dry_peak_dc_ug_m3", label: "DryPeak ΔC" },
              ] as const
            ).map((btn) => (
              <button
                key={btn.k}
                type="button"
                onClick={() => setSortKey(btn.k)}
                className={`cursor-pointer rounded px-2 py-1 font-semibold ${
                  sortKey === btn.k ? "bg-[#1E40AF] text-white" : "bg-[#F8FAFC] text-[#475569]"
                }`}
              >
                Sort: {btn.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-2 pr-3">City</th>
                <th className="py-2 px-2">Tier / IPCC Zone</th>
                <th className="py-2 px-2 text-right">MSW (t/d)</th>
                <th className="py-2 px-2 text-right">BAU GHG (t/km²/yr)</th>
                <th className="py-2 px-2 text-right">t CO₂e / t MSW</th>
                <th className="py-2 px-2 text-right">DryPeak ΔC (µg/m³)</th>
                <th className="py-2 pl-2 text-right">Policy ΔGHG</th>
              </tr>
            </thead>
            <tbody className="tabular-nums divide-y divide-[#F1F5F9]">
              {sortedCities.map((c) => (
                <tr key={c.city_id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2 pr-3 font-sans font-semibold capitalize text-[#1E3A8A]">
                    <button
                      type="button"
                      onClick={() => void runFetchClimate(c.lat, c.lon, `${c.city_id}`)}
                      className="cursor-pointer hover:underline"
                    >
                      {c.city_id}
                    </button>
                  </td>
                  <td className="py-2 px-2 font-sans text-[#475569]">
                    {c.income_id} · {c.ipcc_zone}
                  </td>
                  <td className="py-2 px-2 text-right">{c.msw_t_per_day.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right font-semibold">{c.bau_yr15_ghg_t_km2_yr.toFixed(1)}</td>
                  <td className="py-2 px-2 text-right">{c.bau_t_co2e_per_t_msw.toFixed(3)}</td>
                  <td className="py-2 px-2 text-right text-[#D97706]">{c.bau_yr15_dry_peak_dc_ug_m3.toFixed(2)}</td>
                  <td className="py-2 pl-2 text-right font-semibold text-[#059669]">
                    {c.policy_ghg_delta_pct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
