import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  Database,
  FlaskConical,
  Globe2,
  Layers,
  Wind,
} from 'lucide-react';
import { PageRoute } from '../../simulation/types';

export interface NavItemConfig {
  route: PageRoute;
  label: string;
  shortLabel: string;
  group: 'Core Workspace' | 'Environmental Models' | 'Benchmarking & Rigor';
  description: string;
  icon: typeof Compass;
}

export const NAV_GROUPS: Array<{
  title: 'Core Workspace' | 'Environmental Models' | 'Benchmarking & Rigor';
  items: NavItemConfig[];
}> = [
  {
    title: 'Core Workspace',
    items: [
      {
        route: '/',
        label: 'Overview',
        shortLabel: 'Overview',
        group: 'Core Workspace',
        description: 'Executive summary, clickable scenarios, and 15-year trajectory',
        icon: Compass,
      },
      {
        route: '/spatial',
        label: 'Spatial Explorer',
        shortLabel: 'Spatial Map',
        group: 'Core Workspace',
        description: 'Offline GeoJSON/SVG global clusters and Vientiane infrastructure',
        icon: Globe2,
      },
      {
        route: '/policy-lab',
        label: 'Policy Lab',
        shortLabel: 'Policy Lab',
        group: 'Core Workspace',
        description: 'Vientiane waste policy scenarios and emissions intensity',
        icon: FlaskConical,
      },
    ],
  },
  {
    title: 'Environmental Models',
    items: [
      {
        route: '/ghg',
        label: 'GHG Trajectory',
        shortLabel: 'GHG Curve',
        group: 'Environmental Models',
        description: '15-year IPCC FOD trajectory, 95% PI band, and OWID export',
        icon: Activity,
      },
      {
        route: '/landfill',
        label: 'Landfill & Mass Flow',
        shortLabel: 'Mass Flow',
        group: 'Environmental Models',
        description: 'KM32 capacity tank, closed-loop Sankey, and dual carbon stocks',
        icon: Database,
      },
      {
        route: '/air-quality',
        label: 'Air Quality (PM2.5)',
        shortLabel: 'PM2.5 Air',
        group: 'Environmental Models',
        description: 'Emission loading vs screening-level box model and uncertainty notes',
        icon: Wind,
      },
    ],
  },
  {
    title: 'Benchmarking & Rigor',
    items: [
      {
        route: '/benchmark',
        label: 'Cross-Regional',
        shortLabel: 'Regional',
        group: 'Benchmarking & Rigor',
        description: 'ASEAN & global city matrix with explicit NaN / missing-value handling',
        icon: BarChart3,
      },
      {
        route: '/scenarios',
        label: 'Scenario Matrix',
        shortLabel: 'Scenarios',
        group: 'Benchmarking & Rigor',
        description: 'Side-by-side comparison across Python-calibrated policy runs',
        icon: Layers,
      },
      {
        route: '/methodology',
        label: 'Methodology',
        shortLabel: 'Methods',
        group: 'Benchmarking & Rigor',
        description: 'IPCC FOD equations, mass conservation invariants, and data sources',
        icon: BookOpen,
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItemConfig[] = NAV_GROUPS.flatMap((g) => g.items);

export function getNavItemByRoute(route: PageRoute): NavItemConfig {
  return ALL_NAV_ITEMS.find((item) => item.route === route) ?? ALL_NAV_ITEMS[0];
}
