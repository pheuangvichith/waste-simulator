import type { StyleSpecification } from "maplibre-gl";

// Simplified coastline and graticule for the offline basemap.
const WORLD_LANDMASS_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    // North America
    {
      type: 'Feature' as const,
      properties: { name: 'North America' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[-168, 66], [-140, 70], [-95, 72], [-60, 54], [-67, 44], [-80, 25], [-97, 26], [-88, 15], [-78, 8], [-85, 10], [-105, 20], [-118, 32], [-125, 49], [-145, 60], [-168, 66]]],
      },
    },
    // South America
    {
      type: 'Feature' as const,
      properties: { name: 'South America' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[-78, 9], [-62, 10], [-50, 1], [-35, -6], [-40, -22], [-53, -34], [-68, -54], [-74, -46], [-71, -18], [-81, -5], [-78, 9]]],
      },
    },
    // Europe
    {
      type: 'Feature' as const,
      properties: { name: 'Europe' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[-10, 36], [-9, 43], [-4, 48], [2, 51], [8, 55], [5, 61], [18, 69], [32, 70], [42, 66], [40, 48], [28, 41], [23, 37], [15, 38], [8, 44], [0, 39], [-10, 36]]],
      },
    },
    // Africa
    {
      type: 'Feature' as const,
      properties: { name: 'Africa' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[-17, 15], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11], [41, -2], [40, -15], [33, -26], [20, -35], [12, -18], [9, 4], [-8, 5], [-17, 15]]],
      },
    },
    // Asia & Southeast Asia
    {
      type: 'Feature' as const,
      properties: { name: 'Asia' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[35, 37], [42, 42], [42, 66], [70, 72], [110, 73], [142, 69], [160, 60], [141, 46], [129, 35], [122, 31], [116, 22], [109, 12], [103, 1], [99, 8], [95, 16], [88, 22], [78, 8], [68, 24], [56, 25], [48, 30], [35, 37]]],
      },
    },
    // Indonesia / Maritime SE Asia
    {
      type: 'Feature' as const,
      properties: { name: 'Indonesia' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[96, 5], [105, -6], [115, -8], [125, -8], [128, -2], [118, 2], [108, 1], [96, 5]]],
      },
    },
    // Australia
    {
      type: 'Feature' as const,
      properties: { name: 'Australia' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[[114, -22], [130, -12], [142, -11], [153, -26], [148, -38], [136, -35], [115, -34], [114, -22]]],
      },
    },
  ],
};

const GRATICULE_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    ...[-60, -30, 0, 30, 60].map((lat) => ({
      type: 'Feature' as const,
      properties: {},
      geometry: {
        type: 'LineString' as const,
        coordinates: [[-180, lat], [180, lat]],
      },
    })),
    ...[-120, -60, 0, 60, 120].map((lon) => ({
      type: 'Feature' as const,
      properties: {},
      geometry: {
        type: 'LineString' as const,
        coordinates: [[lon, -75], [lon, 80]],
      },
    })),
  ],
};

export function offlineDarkStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'WasteSim Dark Atlas',
    sources: {
      graticule: { type: 'geojson', data: GRATICULE_GEOJSON },
      landmass: { type: 'geojson', data: WORLD_LANDMASS_GEOJSON },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#071322' } },
      {
        id: 'graticule-lines',
        type: 'line',
        source: 'graticule',
        paint: { 'line-color': 'rgba(148, 163, 184, 0.09)', 'line-width': 1 },
      },
      {
        id: 'land-fill',
        type: 'fill',
        source: 'landmass',
        paint: {
          'fill-color': '#102842',
          'fill-outline-color': 'rgba(148, 163, 184, 0.24)',
        },
      },
    ],
  };
}

