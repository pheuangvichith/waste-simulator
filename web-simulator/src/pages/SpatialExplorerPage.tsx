import { useMemo, useState } from 'react';
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react';
import { BoundaryCaption, getBoundaryPrefix } from '../components/layout/BoundaryCaption';
import { useSimulation } from '../context/SimulationContext';
import {
  GLOBAL_CLUSTER_PINS,
  KM32_HAULAGE_CORRIDOR,
  MEKONG_RIVER_PATH,
  VIENTIANE_DISTRICTS,
  VIENTIANE_PINS,
  WORLD_LAND_FEATURES,
  lineToSvgPath,
  projectVientiane,
  projectWorld,
  ringsToSvgPath,
} from '../geo/geoData';
import { describeBoundary } from '../simulation/boundary';
import { PRESET_ARTIFACTS } from '../simulation/presets';

export function SpatialExplorerPage() {
  const {
    scope,
    setScope,
    params,
    lang,
    presetId,
    currentPoint,
    run,
    selectedYear,
    selectedPinId,
    setSelectedPinId,
    navigate,
  } = useSimulation();

  const boundary = describeBoundary({ scope, params }, lang);
  const isGlobalScope = scope === 'global';

  const [mapMode, setMapMode] = useState<'vientiane' | 'global'>(
    scope === 'global' ? 'global' : 'vientiane'
  );
  const [selectedClusterId, setSelectedClusterId] = useState<string>('cluster-asean');
  const [zoom, setZoom] = useState<number>(1);
  const [showHaulageLayer, setShowHaulageLayer] = useState<boolean>(true);
  const [showRiskHalos, setShowRiskHalos] = useState<boolean>(true);

  const width = 960;
  const height = 460;

  const worldPaths = useMemo(
    () =>
      WORLD_LAND_FEATURES.map((f) => ({
        id: f.id,
        name: f.name,
        d: ringsToSvgPath(f.rings, (lon, lat) => projectWorld(lon, lat, width, height)),
      })),
    []
  );

  const vientianeDistrictPaths = useMemo(
    () =>
      VIENTIANE_DISTRICTS.map((f) => ({
        id: f.id,
        name: f.name,
        d: ringsToSvgPath(f.rings, (lon, lat) => projectVientiane(lon, lat, width, height)),
      })),
    []
  );

  const mekongPath = useMemo(
    () => lineToSvgPath(MEKONG_RIVER_PATH, (lon, lat) => projectVientiane(lon, lat, width, height)),
    []
  );

  const haulagePath = useMemo(
    () =>
      lineToSvgPath(KM32_HAULAGE_CORRIDOR, (lon, lat) => projectVientiane(lon, lat, width, height)),
    []
  );

  const activePin =
    VIENTIANE_PINS.find((p) => p.id === selectedPinId) ?? VIENTIANE_PINS[0];
  const activeCluster =
    GLOBAL_CLUSTER_PINS.find((c) => c.id === selectedClusterId) ?? GLOBAL_CLUSTER_PINS[0];

  // Live scenario status computation per Vientiane infrastructure pin
  const getPinStatus = (pinId: string) => {
    if (isGlobalScope) {
      return {
        status: 'N/A in Global mode',
        color: '#64748B',
        primaryMetric: 'N/A in Global mode',
        secondaryMetric: 'Switch to Vientiane for local telemetry',
        pinCaption: 'Local Vientiane pin telemetry is paused while Global Aggregate scope is active.',
        deepRoute: (pinId === 'pin-xaythany-burn' || pinId === 'pin-sisattanak-aq'
          ? '/air-quality'
          : pinId === 'pin-sikhottabong-transfer'
          ? '/ghg'
          : '/landfill') as '/air-quality' | '/ghg' | '/landfill',
        deepLabel: 'Open Model Diagnostics',
      };
    }

    const { mass, airQuality } = currentPoint;
    const div = 1000;
    const unit = 'kt/yr';
    const areaWideCaption = `Area-wide modeled indicator (${boundary.areaShort}) — not a single-district meter`;
    const areaKm2Str = params.areaKm2.toLocaleString();

    switch (pinId) {
      case 'pin-km32': {
        const level =
          currentPoint.landfillCapacity.remainingCapacityKt <= 0.5 ||
          currentPoint.landfillCapacity.annualOverflowKt > 0.1
            ? 'Critical'
            : currentPoint.km32FillPct >= 80
            ? 'Elevated'
            : 'Nominal';
        return {
          status: level,
          color: level === 'Critical' ? '#DC2626' : level === 'Elevated' ? '#D97706' : '#0D7A5F',
          primaryMetric: `${currentPoint.landfillCapacity.remainingCapacityKt.toFixed(0)} kt rem.`,
          secondaryMetric: `${(mass.landfilledTonnesYr / div).toFixed(1)} ${unit} inflow · ${currentPoint.landfillCapacity.annualOverflowKt.toFixed(1)} kt/yr overflow`,
          pinCaption: `Single facility (${boundary.facilityShort}) serving Vientiane formal collection`,
          deepRoute: '/landfill' as const,
          deepLabel: `Inspect ${boundary.facilityShort} Capacity Tank`,
        };
      }
      case 'pin-saysettha-mrf':
        return {
          status: mass.recycledPct >= 20 ? 'High Throughput' : 'Informal Dominant',
          color: mass.recycledPct >= 20 ? '#2563EB' : '#64748B',
          primaryMetric: `${(mass.recycledTonnesYr / div).toFixed(1)} ${unit}`,
          secondaryMetric: `${mass.recycledPct.toFixed(1)}% material recovery share`,
          pinCaption: areaWideCaption,
          deepRoute: '/landfill' as const,
          deepLabel: 'View Closed-Loop Mass Flow',
        };
      case 'pin-chanthabouly-compost':
        return {
          status: mass.compostedPct >= 15 ? 'Active Valorization' : 'Baseline / Pilot',
          color: '#0D7A5F',
          primaryMetric: `${(mass.compostedTonnesYr / div).toFixed(1)} ${unit}`,
          secondaryMetric: `${mass.compostedPct.toFixed(1)}% bio diversion · ${currentPoint.ghgBioTreatment.toFixed(1)} ${run.unitGhg.split(' ')[0]} (IPCC 4.B)`,
          pinCaption: areaWideCaption,
          deepRoute: '/landfill' as const,
          deepLabel: 'Inspect Bio Diversion Flow',
        };
      case 'pin-sikhottabong-transfer':
        return {
          status: run.params.collectionRatePct >= 75 ? 'Expanded Fleet' : 'Coverage Gap',
          color: run.params.collectionRatePct >= 75 ? '#0D7A5F' : '#D97706',
          primaryMetric: `${((mass.collectedTonnesYr / mass.totalTonnesYr) * 100).toFixed(0)}% Collected`,
          secondaryMetric: `${(mass.collectedTonnesYr / div).toFixed(1)} ${unit} formal stream · ${(mass.wteTonnesYr / div).toFixed(1)} ${unit} WtE`,
          pinCaption: areaWideCaption,
          deepRoute: '/ghg' as const,
          deepLabel: 'Inspect GHG Trajectory',
        };
      case 'pin-xaythany-burn': {
        const high = mass.openBurnedPct > 12;
        return {
          status: high ? 'High Burn Loading' : 'Contained',
          color: high ? '#DC2626' : '#0D7A5F',
          primaryMetric: `${airQuality.pm25OpenBurningTonnesYr.toFixed(0)} t/yr PM2.5`,
          secondaryMetric: `${mass.openBurnedPct.toFixed(1)}% of total MSW openly burned (${airQuality.blackCarbonTonnesYr.toFixed(0)} t/yr BC)`,
          pinCaption: areaWideCaption,
          deepRoute: '/air-quality' as const,
          deepLabel: 'Inspect PM2.5 Air Quality',
        };
      }
      default: {
        if (airQuality.dryPeakDeltaPm25UgM3 === null || airQuality.screeningDeltaPm25UgM3 === null) {
          return {
            status: 'City-Scale Only',
            color: '#64748B',
            primaryMetric: 'N/A',
            secondaryMetric: `${(airQuality.pm25TotalLoadingTonnesYr / 1000).toFixed(0)} kt/yr PM2.5 loading`,
            pinCaption: areaWideCaption,
            deepRoute: '/air-quality' as const,
            deepLabel: 'Open Air Quality Diagnostics',
          };
        }
        const bad = airQuality.dryPeakDeltaPm25UgM3 >= 1.0;
        return {
          status: `Dry-Peak: ${airQuality.dryPeakStagnationRisk}`,
          color: bad ? '#DC2626' : '#0D7A5F',
          primaryMetric: `+${airQuality.dryPeakDeltaPm25UgM3.toFixed(2)} µg/m³`,
          secondaryMetric: `Area-average ΔPM₂.₅ across ${areaKm2Str} km² · Annual +${airQuality.screeningDeltaPm25UgM3.toFixed(2)} µg/m³`,
          pinCaption: `${areaWideCaption} · ΔPM₂.₅ is area-average across ${areaKm2Str} km²`,
          deepRoute: '/air-quality' as const,
          deepLabel: 'Open Box Model Diagnostics',
        };
      }
    }
  };

  const activePinStatus = getPinStatus(activePin.id);
  const presetName =
    presetId === 'custom' ? 'Custom Expert Lab' : PRESET_ARTIFACTS[presetId].shortName;

  const viewW = width / zoom;
  const viewH = height / zoom;
  const viewX = (width - viewW) / 2;
  const viewY = (height - viewH) / 2;

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            Offline Vector GeoJSON / SVG Cartography · Zero External API Keys Required
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Spatial Explorer
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Map layer mode"
            className="flex items-center rounded-md bg-slate-100 p-0.5 border border-slate-200"
          >
            <button
              type="button"
              onClick={() => {
                setMapMode('vientiane');
                setScope('vientiane');
              }}
              aria-pressed={mapMode === 'vientiane'}
              className={`px-3 py-1.5 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap ${
                mapMode === 'vientiane'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Vientiane Infrastructure
            </button>
            <button
              type="button"
              onClick={() => {
                setMapMode('global');
                setScope('global');
              }}
              aria-pressed={mapMode === 'global'}
              className={`px-3 py-1.5 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap ${
                mapMode === 'global'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Global MSW Clusters
            </button>
          </div>
        </div>
      </div>

      {/* Active Area Summary Strip */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 space-y-2">
        <BoundaryCaption
          label={getBoundaryPrefix(lang, 'scope')}
          text={boundary.areaFull}
        />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-slate-100 font-mono tabular-nums text-xs">
          <div>
            <div className="font-sans text-[11px] text-slate-500">Recycled ({selectedYear})</div>
            <div className="font-semibold text-slate-900">
              {(currentPoint.mass.recycledTonnesYr / run.massDivisor).toFixed(1)} {run.unitMass}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                ({currentPoint.mass.recycledPct.toFixed(1)}%)
              </span>
            </div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-500">Composted ({selectedYear})</div>
            <div className="font-semibold text-slate-900">
              {(currentPoint.mass.compostedTonnesYr / run.massDivisor).toFixed(1)} {run.unitMass}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                ({currentPoint.mass.compostedPct.toFixed(1)}%)
              </span>
            </div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-500">Open Burned ({selectedYear})</div>
            <div className="font-semibold text-red-700">
              {(currentPoint.mass.openBurnedTonnesYr / run.massDivisor).toFixed(1)} {run.unitMass}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                ({currentPoint.mass.openBurnedPct.toFixed(1)}%)
              </span>
            </div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-500">Modeled area-average ΔPM₂.₅</div>
            <div className="font-semibold text-slate-900">
              {currentPoint.airQuality.dryPeakDeltaPm25UgM3 !== null
                ? `+${currentPoint.airQuality.dryPeakDeltaPm25UgM3.toFixed(2)} µg/m³ dry`
                : 'N/A in Global mode'}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                {currentPoint.airQuality.screeningDeltaPm25UgM3 !== null
                  ? `(+${currentPoint.airQuality.screeningDeltaPm25UgM3.toFixed(2)} ann)`
                  : `(${(currentPoint.airQuality.pm25TotalLoadingTonnesYr / 1000).toFixed(0)} kt/yr)`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* P0 Scope/Map Mismatch Gate */}
      {isGlobalScope && mapMode === 'vientiane' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <BoundaryCaption
            tone="reference"
            label={getBoundaryPrefix(lang, 'reference')}
            text="Global Aggregate mode is active — switch to Vientiane Capital to inspect local facility routing, or switch map to Global MSW Clusters."
            className="border-amber-200 bg-white/80 text-amber-900"
          />
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMapMode('global')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Switch map to Global Clusters
            </button>
            <button
              type="button"
              onClick={() => setScope('vientiane')}
              className="rounded-md bg-[#0D7A5F] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0B6650]"
            >
              Switch simulation to Vientiane
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Interactive Offline SVG Map + Live Selected Asset Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Map Stage */}
        <div className="xl:col-span-8 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
          {/* Map Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
            <div className="flex items-center gap-3 text-slate-600">
              <span className="font-medium text-slate-900">
                {mapMode === 'vientiane'
                  ? 'Vientiane Capital Basin (17.88°N–18.14°N)'
                  : 'World MSW Clusters (Equirectangular Offline GeoJSON)'}
              </span>
              <span className="hidden sm:inline text-slate-400">·</span>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-500">
                {presetName} ({selectedYear})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {mapMode === 'vientiane' && (
                <button
                  type="button"
                  onClick={() => setShowHaulageLayer((p) => !p)}
                  aria-pressed={showHaulageLayer}
                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                    showHaulageLayer
                      ? 'border-slate-300 bg-white text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Haulage Route
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowRiskHalos((p) => !p)}
                aria-pressed={showRiskHalos}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                  showRiskHalos
                    ? 'border-slate-300 bg-white text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                Impact Halos
              </button>
              <div className="flex items-center border border-slate-200 rounded bg-white ml-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                  aria-label="Zoom out map"
                  className="p-1.5 text-slate-600 hover:bg-slate-50"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset map zoom"
                  className="px-1.5 py-1 text-[11px] font-mono text-slate-600 hover:bg-slate-50 border-x border-slate-200"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                  aria-label="Zoom in map"
                  className="p-1.5 text-slate-600 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* SVG Vector Map Canvas */}
          <div className="relative bg-[#EFF5F9] aspect-[16/10] w-full">
            <svg
              viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label={
                mapMode === 'vientiane'
                  ? 'Interactive offline Vientiane Capital waste infrastructure map'
                  : 'Interactive offline global municipal solid waste clusters map'
              }
              className="w-full h-full block"
            >
              {/* Graticule Lines */}
              {[1, 2, 3, 4, 5].map((i) => (
                <line
                  key={`gx-${i}`}
                  x1={(width / 6) * i}
                  x2={(width / 6) * i}
                  y1={0}
                  y2={height}
                  stroke="#CBD5E1"
                  strokeOpacity={0.45}
                  strokeDasharray="2 4"
                />
              ))}
              {[1, 2, 3].map((i) => (
                <line
                  key={`gy-${i}`}
                  x1={0}
                  x2={width}
                  y1={(height / 4) * i}
                  y2={(height / 4) * i}
                  stroke="#CBD5E1"
                  strokeOpacity={0.45}
                  strokeDasharray="2 4"
                />
              ))}

              {mapMode === 'global' ? (
                <g>
                  {/* Continent Landmass Polygons */}
                  {worldPaths.map((land) => (
                    <path
                      key={land.id}
                      d={land.d}
                      fill="#FFFFFF"
                      stroke="#94A3B8"
                      strokeWidth={0.9}
                    />
                  ))}

                  {/* Global MSW Cluster Bubbles */}
                  {GLOBAL_CLUSTER_PINS.map((cluster) => {
                    const [cx, cy] = projectWorld(cluster.lon, cluster.lat, width, height);
                    const isSelected = cluster.id === selectedClusterId;
                    const r = 9 + Math.sqrt(cluster.medianWasteDensityKgKm2Day) * 1.1;
                    const isFocusAsean = cluster.id === 'cluster-asean';
                    const bubbleColor = isFocusAsean
                      ? '#0D7A5F'
                      : cluster.openBurnBaselinePct > 20
                      ? '#DC2626'
                      : cluster.openBurnBaselinePct > 10
                      ? '#D97706'
                      : '#2563EB';

                    return (
                      <g
                        key={cluster.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Select global cluster ${cluster.name}`}
                        className="cursor-pointer"
                        onClick={() => setSelectedClusterId(cluster.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedClusterId(cluster.id);
                          }
                        }}
                      >
                        {showRiskHalos && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r + 8}
                            fill={bubbleColor}
                            fillOpacity={isSelected ? 0.22 : 0.1}
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={bubbleColor}
                          fillOpacity={isSelected ? 0.92 : 0.75}
                          stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />
                        <text
                          x={cx}
                          y={cy + 3.5}
                          textAnchor="middle"
                          className="fill-white font-mono text-[10px] font-semibold pointer-events-none"
                        >
                          {cluster.medianWasteDensityKgKm2Day.toFixed(0)}
                        </text>
                        <text
                          x={cx}
                          y={cy + r + 13}
                          textAnchor="middle"
                          className="fill-slate-800 font-sans text-[10px] font-medium pointer-events-none"
                        >
                          {cluster.regionCode}
                        </text>
                      </g>
                    );
                  })}
                </g>
              ) : (
                <g>
                  {/* Vientiane Capital Districts */}
                  {vientianeDistrictPaths.map((dist) => (
                    <path
                      key={dist.id}
                      d={dist.d}
                      fill={dist.id === 'xaythany' ? '#F8FAFC' : '#FFFFFF'}
                      stroke="#94A3B8"
                      strokeWidth={1.1}
                    />
                  ))}

                  {/* Mekong River Corridor */}
                  <path
                    d={mekongPath}
                    fill="none"
                    stroke="#60A5FA"
                    strokeWidth={8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={0.55}
                  />
                  <text
                    x={210}
                    y={418}
                    className="fill-blue-700/80 font-mono text-[11px] font-medium"
                  >
                    Mekong River Corridor
                  </text>

                  {/* Route 13 / KM32 Waste Haulage Corridor */}
                  {showHaulageLayer && (
                    <path
                      d={haulagePath}
                      fill="none"
                      stroke="#475569"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                  )}

                  {/* Vientiane Infrastructure Pins with non-overlapping label placement */}
                  {VIENTIANE_PINS.map((pin) => {
                    const [cx, cy] = projectVientiane(pin.lon, pin.lat, width, height);
                    const isSelected = pin.id === activePin.id;
                    const st = getPinStatus(pin.id);
                    const haloRadius = isGlobalScope
                      ? 16
                      : pin.id === 'pin-km32'
                      ? 18 + Math.min(26, currentPoint.km32FillPct * 0.24)
                      : pin.id === 'pin-xaythany-burn'
                      ? 14 + currentPoint.mass.openBurnedPct * 0.9
                      : 18;
                    const labelW = pin.shortLabel.length * 6.8 + 16;
                    const placeLeft =
                      pin.id === 'pin-sikhottabong-transfer' ||
                      pin.id === 'pin-km32' ||
                      pin.id === 'pin-chanthabouly-compost';
                    const rectX = placeLeft ? cx - labelW - 12 : cx + 12;
                    const rectY =
                      pin.id === 'pin-chanthabouly-compost' ? cy + 8 : cy - 11;

                    return (
                      <g
                        key={pin.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${pin.name}`}
                        className="cursor-pointer"
                        onClick={() => setSelectedPinId(pin.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedPinId(pin.id);
                          }
                        }}
                      >
                        {showRiskHalos && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={haloRadius}
                            fill={st.color}
                            fillOpacity={isSelected ? 0.22 : 0.12}
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSelected ? 10 : 8}
                          fill={st.color}
                          stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                          strokeWidth={isSelected ? 2.5 : 2}
                        />
                        <rect
                          x={rectX}
                          y={rectY}
                          width={labelW}
                          height={21}
                          rx={4}
                          fill="#FFFFFF"
                          fillOpacity={0.96}
                          stroke={isSelected ? '#0F172A' : '#CBD5E1'}
                          strokeWidth={isSelected ? 1.2 : 0.8}
                        />
                        <text
                          x={rectX + 8}
                          y={rectY + 14}
                          className="fill-slate-900 font-sans text-[11px] font-medium pointer-events-none"
                        >
                          {pin.shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Right Side: Live Spatial Asset Status Panel */}
        <div className="xl:col-span-4 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
          {mapMode === 'vientiane' ? (
            <>
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{activePin.district}</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {activePin.lat.toFixed(3)}°N, {activePin.lon.toFixed(3)}°E
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-slate-900">
                    {activePin.name}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {activePin.description}
                  </p>
                  <BoundaryCaption
                    tone="reference"
                    label={getBoundaryPrefix(lang, activePin.id === 'pin-km32' && !isGlobalScope ? 'facility' : 'scope')}
                    text={activePinStatus.pinCaption}
                    className="mt-2"
                  />
                </div>

                <div className="border-y border-slate-200 py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Live Scenario Status ({selectedYear})</span>
                    <span className="font-semibold" style={{ color: activePinStatus.color }}>
                      {activePinStatus.status}
                    </span>
                  </div>
                  <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {activePinStatus.primaryMetric}
                  </div>
                  <div className="font-mono text-xs text-slate-600 tabular-nums">
                    {activePinStatus.secondaryMetric}
                  </div>
                </div>

                {/* Quick Infrastructure Pin Selector List */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800">
                    Vientiane Infrastructure Sites (6)
                  </div>
                  <div className="space-y-0.5">
                    {VIENTIANE_PINS.map((pin) => {
                      const st = getPinStatus(pin.id);
                      const isSel = pin.id === activePin.id;
                      return (
                        <button
                          key={pin.id}
                          type="button"
                          onClick={() => setSelectedPinId(pin.id)}
                          className={`flex w-full items-start justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                            isSel
                              ? 'bg-slate-100 font-semibold text-slate-900'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <span className="flex items-start gap-1.5 min-w-0">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: st.color }} />
                            <span className="whitespace-normal leading-snug text-left">{pin.shortLabel}</span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0 whitespace-nowrap">
                            {st.primaryMetric}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(activePinStatus.deepRoute)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0D7A5F] px-3 py-2 text-center text-xs font-medium text-white hover:bg-[#0B6650] transition-colors whitespace-normal leading-snug"
              >
                <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                <span>{activePinStatus.deepLabel}</span>
              </button>
            </>
          ) : (
            <>
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>World Bank Cluster · {activeCluster.regionCode}</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {activeCluster.lat.toFixed(1)}°, {activeCluster.lon.toFixed(1)}°
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-slate-900">
                    {activeCluster.name}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {activeCluster.notes}
                  </p>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Median Waste Density</div>
                    <div className="text-base font-semibold text-slate-900">
                      {activeCluster.medianWasteDensityKgKm2Day.toFixed(1)} kg/km²·d
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Mean Collection ({activeCluster.nCountries} ctry)</div>
                    <div className="text-base font-semibold text-slate-900">
                      {activeCluster.collectionBaselinePct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Open Burn · Controlled</div>
                    <div className="text-xs font-semibold text-red-700">
                      {activeCluster.openBurnBaselinePct.toFixed(1)}% · <span className="text-[#0D7A5F]">{activeCluster.controlledPct.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Median Solid GHG</div>
                    <div className="text-xs font-semibold text-slate-900">
                      {activeCluster.medianSolidGhgDensity.toFixed(1)} t CO₂e/km²·yr
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-800">
                    Regional Clusters ({GLOBAL_CLUSTER_PINS.length})
                  </div>
                  {GLOBAL_CLUSTER_PINS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedClusterId(c.id)}
                      className={`flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                        c.id === activeCluster.id
                          ? 'bg-slate-100 font-semibold text-slate-900'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="whitespace-normal leading-snug text-left">{c.name}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0 whitespace-nowrap ml-2">
                        {c.medianSolidGhgDensity.toFixed(1)} t/km²·yr
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMapMode('vientiane');
                  setScope('vientiane');
                }}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
              >
                Zoom to Vientiane Capital Infrastructure
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
