import modelArtifactsRaw from '../data/model_artifacts.json';

export interface GeoPolygonFeature {
  id: string;
  name: string;
  rings: Array<Array<[number, number]>>; // [lon, lat]
}

export interface GlobalClusterPin {
  id: string;
  name: string;
  regionCode: string;
  lon: number;
  lat: number;
  nCountries: number;
  medianWasteDensityKgKm2Day: number;
  collectionBaselinePct: number;
  controlledPct: number;
  openBurnBaselinePct: number;
  medianSolidGhgDensity: number;
  medianPm25Density: number;
  dominantPathway: string;
  notes: string;
}

export interface VientianeInfrastructurePin {
  id: string;
  name: string;
  shortLabel: string;
  district: string;
  category: 'landfill' | 'mrf' | 'compost' | 'transfer' | 'burn_zone' | 'air_monitor';
  lon: number;
  lat: number;
  description: string;
}

interface RegionalSummaryEntry {
  region_id: string;
  label: string;
  n_countries: number;
  median_waste_density: number;
  mean_collection_rate: number;
  mean_pct_controlled: number;
  mean_pct_unmanaged: number;
  mean_pct_open_burn: number;
  median_solid_ghg: number;
  median_pm25_4c: number;
}

const modelArtifacts = modelArtifactsRaw as unknown as {
  benchmarks: {
    regional_summary: RegionalSummaryEntry[];
  };
};

const REGION_META: Record<
  string,
  { id: string; lon: number; lat: number; dominantPathway: string; notes: string }
> = {
  ASEAN_PEERS: {
    id: 'cluster-asean',
    lon: 102.63,
    lat: 17.97,
    dominantPathway: 'Semi-managed landfills & peri-urban open burning',
    notes: '9 ASEAN peer countries in dataset; focus region for Vientiane Capital Field 2024 calibration.',
  },
  EAS: {
    id: 'cluster-east-asia',
    lon: 121.5,
    lat: 33.8,
    dominantPathway: 'Mixed sanitary landfill, WtE & regional unmanaged dumps',
    notes: '22 East Asia & Pacific countries spanning high-income WtE and emerging peri-urban collection.',
  },
  SAS: {
    id: 'cluster-south-asia',
    lon: 77.2,
    lat: 23.4,
    dominantPathway: 'High-density unmanaged dumps & open burning',
    notes: '6 South Asian countries with highest median waste generation density and open-burn PM2.5 loading.',
  },
  ECS: {
    id: 'cluster-europe',
    lon: 11.4,
    lat: 48.8,
    dominantPathway: 'Controlled recovery, LFG capture & engineered landfills',
    notes: '38 Europe & Central Asia countries with strong formal collection and controlled treatment share.',
  },
  SSF: {
    id: 'cluster-ssa',
    lon: 19.2,
    lat: -1.8,
    dominantPathway: 'Unmanaged dumps & uncontrolled burning',
    notes: '13 Sub-Saharan African countries with lowest formal collection coverage and highest open-burn share.',
  },
  LCN: {
    id: 'cluster-latam',
    lon: -56.4,
    lat: -16.5,
    dominantPathway: 'Municipal collection with mixed landfill & dump disposal',
    notes: '31 Latin America & Caribbean countries with high formal collection but moderate controlled treatment.',
  },
  NAC: {
    id: 'cluster-na',
    lon: -97.5,
    lat: 39.8,
    dominantPathway: 'Engineered LFG landfills & MRF recovery',
    notes: '3 North American countries with ~99.7% collection coverage and negligible open burning.',
  },
  MEA: {
    id: 'cluster-mea',
    lon: 42.0,
    lat: 25.0,
    dominantPathway: 'Arid-climate landfilling with moderate open burning',
    notes: '13 Middle East & North Africa countries in model_artifacts.json regional benchmark.',
  },
};

export const GLOBAL_CLUSTER_PINS: GlobalClusterPin[] =
  modelArtifacts.benchmarks.regional_summary.map((row) => {
    const meta = REGION_META[row.region_id] ?? {
      id: `cluster-${row.region_id.toLowerCase()}`,
      lon: 0,
      lat: 0,
      dominantPathway: 'Municipal solid waste benchmark cluster',
      notes: 'Derived from model_artifacts.json benchmarks.regional_summary.',
    };
    return {
      id: meta.id,
      name: row.label,
      regionCode: row.region_id,
      lon: meta.lon,
      lat: meta.lat,
      nCountries: row.n_countries,
      medianWasteDensityKgKm2Day: Number(row.median_waste_density.toFixed(1)),
      collectionBaselinePct: Number((row.mean_collection_rate * 100).toFixed(1)),
      controlledPct: Number((row.mean_pct_controlled * 100).toFixed(1)),
      openBurnBaselinePct: Number((row.mean_pct_open_burn * 100).toFixed(1)),
      medianSolidGhgDensity: Number(row.median_solid_ghg.toFixed(1)),
      medianPm25Density: Number(row.median_pm25_4c.toFixed(2)),
      dominantPathway: meta.dominantPathway,
      notes: meta.notes,
    };
  });

/**
 * Offline simplified Natural Earth continent & major island polygons ([lon, lat]).
 * Projected cleanly into SVG space with zero external map APIs or network calls.
 */
export const WORLD_LAND_FEATURES: GeoPolygonFeature[] = [
  {
    id: 'north-america',
    name: 'North America',
    rings: [
      [
        [-168, 65], [-162, 70], [-140, 70], [-125, 71], [-95, 69], [-78, 63],
        [-64, 60], [-55, 52], [-66, 44], [-74, 40], [-81, 31], [-81, 25],
        [-84, 29], [-97, 26], [-97, 19], [-88, 21], [-83, 10], [-78, 8],
        [-85, 11], [-93, 15], [-105, 20], [-112, 31], [-117, 32], [-124, 41],
        [-125, 49], [-136, 58], [-152, 60], [-165, 60], [-168, 65],
      ],
    ],
  },
  {
    id: 'greenland',
    name: 'Greenland',
    rings: [
      [
        [-52, 60], [-42, 60], [-22, 70], [-18, 81], [-45, 83], [-68, 76], [-56, 68], [-52, 60],
      ],
    ],
  },
  {
    id: 'south-america',
    name: 'South America',
    rings: [
      [
        [-78, 9], [-72, 12], [-61, 10], [-50, 1], [-35, -6], [-39, -18],
        [-48, -26], [-55, -35], [-65, -42], [-69, -55], [-74, -52], [-73, -38],
        [-71, -18], [-81, -5], [-79, 2], [-78, 9],
      ],
    ],
  },
  {
    id: 'europe',
    name: 'Europe',
    rings: [
      [
        [-9, 37], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 58],
        [5, 61], [15, 69], [28, 71], [42, 67], [58, 69], [60, 55], [46, 47],
        [38, 45], [29, 41], [23, 37], [18, 40], [12, 45], [8, 44], [3, 42],
        [-5, 36], [-9, 37],
      ],
    ],
  },
  {
    id: 'uk-ireland',
    name: 'British Isles',
    rings: [
      [
        [-6, 50], [1, 51], [1, 53], [-3, 58], [-6, 57], [-5, 52], [-6, 50],
      ],
    ],
  },
  {
    id: 'africa',
    name: 'Africa',
    rings: [
      [
        [-17, 15], [-13, 28], [-6, 36], [10, 37], [11, 33], [25, 32], [33, 31],
        [43, 12], [51, 11], [41, -2], [40, -15], [35, -24], [28, -33], [18, -34],
        [15, -26], [12, -16], [12, -6], [9, 4], [-5, 5], [-15, 11], [-17, 15],
      ],
    ],
  },
  {
    id: 'madagascar',
    name: 'Madagascar',
    rings: [
      [
        [44, -25], [47, -25], [50, -13], [48, -12], [44, -20], [44, -25],
      ],
    ],
  },
  {
    id: 'asia',
    name: 'Asia',
    rings: [
      [
        [27, 41], [42, 42], [48, 46], [60, 55], [60, 69], [85, 73], [115, 74],
        [145, 71], [172, 66], [162, 58], [142, 54], [135, 44], [128, 35],
        [121, 39], [122, 31], [114, 22], [108, 21], [109, 12], [104, 10],
        [100, 14], [103, 2], [99, 6], [97, 17], [90, 22], [80, 15], [77, 8],
        [72, 21], [67, 25], [56, 26], [50, 30], [58, 22], [44, 13], [35, 30],
        [36, 37], [27, 41],
      ],
    ],
  },
  {
    id: 'japan',
    name: 'Japan',
    rings: [
      [
        [130, 31], [136, 34], [141, 36], [145, 44], [141, 45], [139, 39], [131, 34], [130, 31],
      ],
    ],
  },
  {
    id: 'maritime-sea',
    name: 'Maritime Southeast Asia',
    rings: [
      [
        [96, 5], [105, -6], [114, -8], [106, -3], [98, 2], [96, 5],
      ],
      [
        [109, 2], [117, 6], [118, -3], [111, -3], [109, 2],
      ],
      [
        [120, 18], [125, 12], [125, 6], [121, 13], [120, 18],
      ],
    ],
  },
  {
    id: 'australia',
    name: 'Australia',
    rings: [
      [
        [114, -22], [122, -17], [131, -12], [136, -12], [142, -11], [146, -18],
        [153, -27], [150, -37], [140, -38], [131, -32], [115, -34], [113, -26], [114, -22],
      ],
    ],
  },
  {
    id: 'new-zealand',
    name: 'New Zealand',
    rings: [
      [
        [167, -46], [172, -43], [178, -37], [174, -35], [171, -41], [167, -46],
      ],
    ],
  },
];

/**
 * Offline Vientiane Capital District Polygons ([lon, lat])
 * Bounding box: lon [102.48, 102.88], lat [17.88, 18.14]
 */
export const VIENTIANE_DISTRICTS: GeoPolygonFeature[] = [
  {
    id: 'sikhottabong',
    name: 'Sikhottabong',
    rings: [
      [
        [102.50, 17.97], [102.56, 18.04], [102.61, 18.03], [102.61, 17.97], [102.57, 17.95], [102.51, 17.95], [102.50, 17.97],
      ],
    ],
  },
  {
    id: 'chanthabouly',
    name: 'Chanthabouly',
    rings: [
      [
        [102.57, 17.95], [102.61, 17.97], [102.63, 18.01], [102.64, 17.96], [102.61, 17.94], [102.57, 17.95],
      ],
    ],
  },
  {
    id: 'sisattanak',
    name: 'Sisattanak',
    rings: [
      [
        [102.61, 17.94], [102.64, 17.96], [102.67, 17.94], [102.66, 17.90], [102.61, 17.91], [102.61, 17.94],
      ],
    ],
  },
  {
    id: 'saysettha',
    name: 'Saysettha',
    rings: [
      [
        [102.63, 18.01], [102.71, 18.02], [102.74, 17.96], [102.67, 17.94], [102.64, 17.96], [102.63, 18.01],
      ],
    ],
  },
  {
    id: 'xaythany',
    name: 'Xaythany (KM32 Corridor)',
    rings: [
      [
        [102.61, 18.03], [102.68, 18.12], [102.84, 18.12], [102.85, 18.03], [102.74, 17.96], [102.71, 18.02], [102.63, 18.01], [102.61, 18.03],
      ],
    ],
  },
  {
    id: 'hadxaifong',
    name: 'Hadxaifong',
    rings: [
      [
        [102.61, 17.91], [102.66, 17.90], [102.74, 17.96], [102.79, 17.92], [102.72, 17.89], [102.61, 17.91],
      ],
    ],
  },
];

// Mekong River corridor polyline along Vientiane southern border
export const MEKONG_RIVER_PATH: Array<[number, number]> = [
  [102.49, 17.96],
  [102.54, 17.945],
  [102.60, 17.95],
  [102.62, 17.915],
  [102.67, 17.895],
  [102.74, 17.892],
  [102.82, 17.91],
  [102.87, 17.93],
];

// Route 13 South & KM32 Haulage Corridor
export const KM32_HAULAGE_CORRIDOR: Array<[number, number]> = [
  [102.568, 17.992], // Sikhottabong Transfer
  [102.608, 17.968], // Chanthabouly Core
  [102.662, 17.981], // Saysettha MRF
  [102.712, 18.046], // Xaythany Corridor
  [102.796, 18.081], // KM32 Landfill
];

export const VIENTIANE_PINS: VientianeInfrastructurePin[] = [
  {
    id: 'pin-km32',
    name: 'KM32 Municipal Landfill',
    shortLabel: 'KM32 Landfill',
    district: 'Xaythany District',
    category: 'landfill',
    lon: 102.796,
    lat: 18.081,
    description:
      'Primary ~50–70 ha municipal disposal site 32 km northeast of Vientiane center (1.05 Mt remaining baseline capacity). Anchors methane FOD stock and capacity breach horizon.',
  },
  {
    id: 'pin-saysettha-mrf',
    name: 'Saysettha Material Recovery Facility',
    shortLabel: 'Saysettha MRF',
    district: 'Saysettha District',
    category: 'mrf',
    lon: 102.662,
    lat: 17.981,
    description:
      'Regional dry-recyclables sorting hub intercepting PET, HDPE, paperboard, and aluminum before KM32 haulage.',
  },
  {
    id: 'pin-chanthabouly-compost',
    name: 'Chanthabouly Organics & Composting Hub',
    shortLabel: 'Organics Hub',
    district: 'Chanthabouly District',
    category: 'compost',
    lon: 102.608,
    lat: 17.968,
    description:
      'Source-separated fresh market & restaurant organic diversion facility routing biodegradable organics into composting and anaerobic digestion (IPCC 4.B).',
  },
  {
    id: 'pin-sikhottabong-transfer',
    name: 'Sikhottabong Transfer & Fleet Depot',
    shortLabel: 'Transfer Depot',
    district: 'Sikhottabong District',
    category: 'transfer',
    lon: 102.568,
    lat: 17.992,
    description:
      'Western municipal collection consolidation depot governing formal collection coverage and residual routing to KM32 / WtE.',
  },
  {
    id: 'pin-xaythany-burn',
    name: 'Xaythany Peri-Urban Open-Burn Zone',
    shortLabel: 'Peri-Urban Burn Zone',
    district: 'Xaythany District',
    category: 'burn_zone',
    lon: 102.712,
    lat: 18.046,
    description:
      'Unserved peri-urban residential fringe where uncollected waste experiences dry-season backyard burning.',
  },
  {
    id: 'pin-sisattanak-aq',
    name: 'Sisattanak Mekong Air Monitor',
    shortLabel: 'Mekong AQ Monitor',
    district: 'Sisattanak District',
    category: 'air_monitor',
    lon: 102.634,
    lat: 17.934,
    description:
      'Urban core PM2.5 receptor benchmark for the screening-level atmospheric box model (annual harmonic & dry-season stagnation peak ΔC).',
  },
];

// Projection helpers for pure SVG rendering
export function projectWorld(lon: number, lat: number, width = 960, height = 460): [number, number] {
  const x = ((lon + 180) / 360) * width;
  const clampedLat = Math.max(-60, Math.min(84, lat));
  const y = ((84 - clampedLat) / (84 - -60)) * height;
  return [x, y];
}

export function projectVientiane(
  lon: number,
  lat: number,
  width = 960,
  height = 460,
): [number, number] {
  const minLon = 102.47;
  const maxLon = 102.89;
  const minLat = 17.875;
  const maxLat = 18.145;
  const x = ((lon - minLon) / (maxLon - minLon)) * width;
  const y = ((maxLat - lat) / (maxLat - minLat)) * height;
  return [x, y];
}

export function ringsToSvgPath(
  rings: Array<Array<[number, number]>>,
  projector: (lon: number, lat: number) => [number, number],
): string {
  return rings
    .map((ring) => {
      const pts = ring.map(([lon, lat]) => {
        const [x, y] = projector(lon, lat);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      return `M ${pts.join(' L ')} Z`;
    })
    .join(' ');
}

export function lineToSvgPath(
  coords: Array<[number, number]>,
  projector: (lon: number, lat: number) => [number, number],
): string {
  const pts = coords.map(([lon, lat]) => {
    const [x, y] = projector(lon, lat);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `M ${pts.join(' L ')}`;
}
