import { AlertTriangle } from 'lucide-react';
import type { WorkspaceLang } from '../../i18n/workspaceCopy';
import { MassBalanceBreakdown } from '../../simulation/types';
import { BoundaryCaption, getBoundaryPrefix } from '../layout/BoundaryCaption';

interface MassFlowSankeyProps {
  mass: MassBalanceBreakdown;
  unitMass: 'kt/yr' | 'Mt/yr';
  massDivisor: number;
  year: number;
  scopeLabel: string;
  wasteStreamCaption?: string;
  landfillNodeLabel?: string;
  overflowPrefix?: string;
  lang?: WorkspaceLang;
}

export function MassFlowSankey({
  mass,
  unitMass,
  massDivisor,
  year,
  scopeLabel,
  wasteStreamCaption,
  landfillNodeLabel = 'KM32 / Engineered Landfill',
  overflowPrefix = 'KM32',
  lang = 'en',
}: MassFlowSankeyProps) {
  const width = 780;
  const height = 340;
  const topY = 34;
  const usableH = 272;

  const totalMassDisplay = mass.totalTonnesYr / massDivisor;
  const informalPct = mass.recycledPct;
  const collectedPct = (mass.collectedTonnesYr / mass.totalTonnesYr) * 100;
  const uncollectedPct = Math.max(0, 100 - informalPct - collectedPct);
  const overflowPct = (mass.overflowTonnesYr / mass.totalTonnesYr) * 100;

  // Column X positions
  const x0 = 24;
  const colW = 16;
  const x1 = 272;
  const x2 = 540;

  // Column 1: Informal Recovery + Formally Collected + Uncollected
  const midGap = 12;
  const minMidH = 28;
  const midFlexH = Math.max(0, usableH - midGap * 2 - minMidH * 3);
  const midPctSum = Math.max(1e-6, informalPct + collectedPct + uncollectedPct);
  const informalH = minMidH + (informalPct / midPctSum) * midFlexH;
  const collectedH = minMidH + (collectedPct / midPctSum) * midFlexH;
  const uncollectedH = minMidH + (uncollectedPct / midPctSum) * midFlexH;
  const yInformal = topY;
  const yCollected = yInformal + informalH + midGap;
  const yUncollected = yCollected + collectedH + midGap;

  // Right fates (6 mutually exclusive closed-loop nodes summing strictly to 100%)
  const allFates = [
    {
      id: 'recycled',
      label: 'Informal / MRF Recycling',
      pct: mass.recycledPct,
      tonnes: mass.recycledTonnesYr / massDivisor,
      color: '#2563EB',
    },
    {
      id: 'composted',
      label: 'Organic Composting / AD',
      pct: mass.compostedPct,
      tonnes: mass.compostedTonnesYr / massDivisor,
      color: '#0D7A5F',
    },
    {
      id: 'wte',
      label: 'WtE Energy Recovery',
      pct: mass.wtePct,
      tonnes: mass.wteTonnesYr / massDivisor,
      color: '#7C3AED',
    },
    {
      id: 'landfill',
      label: landfillNodeLabel,
      pct: mass.landfilledPct,
      tonnes: mass.landfilledTonnesYr / massDivisor,
      color: '#475569',
    },
    {
      id: 'burned',
      label: 'Open Burning (PM2.5)',
      pct: mass.openBurnedPct,
      tonnes: mass.openBurnedTonnesYr / massDivisor,
      color: '#DC2626',
    },
    {
      id: 'dumped',
      label: 'Uncollected Dumping',
      pct: mass.uncollectedDumpedPct,
      tonnes: mass.uncollectedDumpedTonnesYr / massDivisor,
      color: '#D97706',
    },
  ];

  // Collapse < 0.05% inactive pathways into a clean summary pill so active right-side labels never overlap vertically
  const activeFates = allFates.filter((fate) => fate.pct >= 0.05);
  const inactiveFates = allFates.filter((fate) => fate.pct < 0.05);

  const rightGap = 12;
  const minRightH = 18;
  const rightTotalGaps = rightGap * Math.max(0, activeFates.length - 1);
  const rightFlexH = Math.max(0, usableH - rightTotalGaps - minRightH * activeFates.length);
  const activePctSum = Math.max(1e-6, activeFates.reduce((sum, fate) => sum + fate.pct, 0));
  let cursorY = topY;
  const rightNodes = activeFates.map((fate) => {
    const h = minRightH + (fate.pct / activePctSum) * rightFlexH;
    const node = { ...fate, y: cursorY, h };
    cursorY += h + rightGap;
    return node;
  });

  const nodeMap: Record<string, (typeof rightNodes)[number] | undefined> = Object.fromEntries(
    rightNodes.map((n) => [n.id, n]),
  );

  const ribbonPath = (
    xA: number,
    yA0: number,
    yA1: number,
    xB: number,
    yB0: number,
    yB1: number,
  ) => {
    const cx = (xA + xB) / 2;
    return [
      `M ${xA} ${yA0.toFixed(1)}`,
      `C ${cx} ${yA0.toFixed(1)}, ${cx} ${yB0.toFixed(1)}, ${xB} ${yB0.toFixed(1)}`,
      `L ${xB} ${yB1.toFixed(1)}`,
      `C ${cx} ${yB1.toFixed(1)}, ${cx} ${yA1.toFixed(1)}, ${xA} ${yA1.toFixed(1)}`,
      'Z',
    ].join(' ');
  };

  // Source splits on column 0 -> column 1
  const srcInformalEnd = topY + (informalPct / 100) * usableH;
  const srcCollectedEnd = srcInformalEnd + (collectedPct / 100) * usableH;

  // Partition uncollected vs overflow into burn & dump without double-counting
  const burnDumpTotal = Math.max(1e-9, mass.openBurnedPct + mass.uncollectedDumpedPct);
  const burnFrac = mass.openBurnedPct / burnDumpTotal;
  const ovToBurn = overflowPct * burnFrac;
  const ovToDump = overflowPct * (1 - burnFrac);
  const uncolToBurn = Math.max(0, mass.openBurnedPct - ovToBurn);
  const uncolToDump = Math.max(0, mass.uncollectedDumpedPct - ovToDump);

  const safeCollectedDenom = Math.max(0.001, collectedPct);
  const safeUncollectedDenom = Math.max(0.001, uncollectedPct);

  const collectedOutgoing = [
    { target: nodeMap.composted, pct: mass.compostedPct, color: '#0D7A5F', isOverflow: false },
    { target: nodeMap.wte, pct: mass.wtePct, color: '#7C3AED', isOverflow: false },
    { target: nodeMap.landfill, pct: mass.landfilledPct, color: '#475569', isOverflow: false },
    { target: nodeMap.burned, pct: ovToBurn, color: '#DC2626', isOverflow: true },
    { target: nodeMap.dumped, pct: ovToDump, color: '#D97706', isOverflow: true },
  ].filter(
    (o): o is { target: (typeof rightNodes)[number]; pct: number; color: string; isOverflow: boolean } =>
      Boolean(o.target) && o.pct > 0.01,
  );

  let colCursor = yCollected;
  let burnInCursor = nodeMap.burned?.y ?? topY;
  let dumpInCursor = nodeMap.dumped?.y ?? topY;

  const collectedRibbons = collectedOutgoing.map((o, idx) => {
      const srcH = (o.pct / safeCollectedDenom) * collectedH;
      const yA0 = colCursor;
      const yA1 = colCursor + srcH;
      colCursor = yA1;

      let yB0 = o.target.y;
      let yB1 = o.target.y + o.target.h;
      if (o.target.id === 'burned') {
        const destH = (o.pct / Math.max(0.001, mass.openBurnedPct)) * o.target.h;
        yB0 = burnInCursor;
        yB1 = burnInCursor + destH;
        burnInCursor = yB1;
      } else if (o.target.id === 'dumped') {
        const destH = (o.pct / Math.max(0.001, mass.uncollectedDumpedPct)) * o.target.h;
        yB0 = dumpInCursor;
        yB1 = dumpInCursor + destH;
        dumpInCursor = yB1;
      }

      return (
        <path
          key={`col-${o.target.id}-${idx}`}
          d={ribbonPath(x1 + colW, yA0, yA1, x2, yB0, yB1)}
          fill={o.color}
          fillOpacity={o.isOverflow ? 0.28 : 0.22}
          stroke={o.isOverflow ? '#DC2626' : 'none'}
          strokeDasharray={o.isOverflow ? '4 2' : undefined}
          strokeWidth={o.isOverflow ? 0.8 : 0}
        />
      );
    });

  let uncolCursor = yUncollected;
  const uncollectedOutgoing = [
    { target: nodeMap.burned, pct: uncolToBurn, color: '#DC2626', yB0: burnInCursor },
    { target: nodeMap.dumped, pct: uncolToDump, color: '#D97706', yB0: dumpInCursor },
  ].filter(
    (o): o is { target: (typeof rightNodes)[number]; pct: number; color: string; yB0: number } =>
      Boolean(o.target) && o.pct > 0.01,
  );

  const uncollectedRibbons = uncollectedOutgoing.map((o) => {
      const srcH = (o.pct / safeUncollectedDenom) * uncollectedH;
      const yA0 = uncolCursor;
      const yA1 = uncolCursor + srcH;
      uncolCursor = yA1;

      const destH = (o.pct / Math.max(0.001, o.target.pct)) * o.target.h;
      return (
        <path
          key={`uncol-${o.target.id}`}
          d={ribbonPath(x1 + colW, yA0, yA1, x2, o.yB0, o.yB0 + destH)}
          fill={o.color}
          fillOpacity={0.22}
        />
      );
    });

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Closed-Loop Municipal Solid Waste Mass Flow ({year})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {scopeLabel} · Pre-collection informal recycling, formal collection, WtE recovery &amp; strict 100% fate conservation
          </p>
          {wasteStreamCaption && (
            <BoundaryCaption
              label={getBoundaryPrefix(lang, 'scope')}
              text={wasteStreamCaption}
              className="mt-1.5"
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mass.overflowTonnesYr > 1 && (
            <span className="inline-flex items-center gap-1 rounded bg-red-50 border border-red-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-700 tabular-nums">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {overflowPrefix} Overflow: {(mass.overflowTonnesYr / massDivisor).toFixed(1)} {unitMass} → Open Dump/Burn
            </span>
          )}
          <span className="font-mono text-xs font-semibold text-[#0D7A5F] tabular-nums">
            Sum = {mass.closureSumPct.toFixed(1)}% ({totalMassDisplay.toFixed(1)} {unitMass})
          </span>
        </div>
      </div>

      <div className="w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Closed-loop mass flow diagram for ${year}, total ${totalMassDisplay.toFixed(1)} ${unitMass}`}
          className="w-full h-auto block"
        >
          {/* Column Headers */}
          <text x={x0} y={18} className="fill-slate-500 font-mono text-[10px]">
            1. GENERATED MSW
          </text>
          <text x={x1} y={18} className="fill-slate-500 font-mono text-[10px]">
            2. PRE-SORT &amp; COLLECTION
          </text>
          <text x={x2} y={18} className="fill-slate-500 font-mono text-[10px]">
            3. FINAL MASS FATE (100%)
          </text>

          {/* Ribbons: Generated -> Informal Recycling, Collected, Uncollected */}
          <path
            d={ribbonPath(x0 + colW, topY, srcInformalEnd, x1, yInformal, yInformal + informalH)}
            fill="#2563EB"
            fillOpacity={0.2}
          />
          <path
            d={ribbonPath(
              x0 + colW,
              srcInformalEnd,
              srcCollectedEnd,
              x1,
              yCollected,
              yCollected + collectedH,
            )}
            fill="#0F766E"
            fillOpacity={0.18}
          />
          <path
            d={ribbonPath(
              x0 + colW,
              srcCollectedEnd,
              topY + usableH,
              x1,
              yUncollected,
              yUncollected + uncollectedH,
            )}
            fill="#DC2626"
            fillOpacity={0.16}
          />

          {/* Ribbon: Informal Recycling -> Material Recycling */}
          {nodeMap.recycled && (
            <path
              d={ribbonPath(
                x1 + colW,
                yInformal,
                yInformal + informalH,
                x2,
                nodeMap.recycled.y,
                nodeMap.recycled.y + nodeMap.recycled.h,
              )}
              fill="#2563EB"
              fillOpacity={0.22}
            />
          )}

          {/* Ribbons: Collected & Uncollected -> Fates */}
          {collectedRibbons}
          {uncollectedRibbons}

          {/* Node 0: Total Generated */}
          <rect x={x0} y={topY} width={colW} height={usableH} rx={2} fill="#0F172A" />
          <text x={x0 + colW + 10} y={topY + 18} className="fill-slate-900 font-sans text-xs font-semibold">
            Total Generated
          </text>
          <text x={x0 + colW + 10} y={topY + 34} className="fill-slate-600 font-mono text-[11px]">
            {totalMassDisplay.toFixed(1)} {unitMass}
          </text>

          {/* Node 1A: Informal Pre-Collection Recovery */}
          <rect x={x1} y={yInformal} width={colW} height={informalH} rx={2} fill="#2563EB" />
          <text x={x1 + colW + 10} y={yInformal + 11} className="fill-slate-900 font-sans text-[11px] font-semibold">
            Informal Recovery
          </text>
          <text x={x1 + colW + 10} y={yInformal + 24} className="fill-slate-600 font-mono text-[10px]">
            {informalPct.toFixed(1)}% · {(mass.recycledTonnesYr / massDivisor).toFixed(1)} {unitMass.split('/')[0]}
          </text>

          {/* Node 1B: Formally Collected */}
          <rect x={x1} y={yCollected} width={colW} height={collectedH} rx={2} fill="#0F766E" />
          <text x={x1 + colW + 10} y={yCollected + 16} className="fill-slate-900 font-sans text-xs font-semibold">
            Formally Collected
          </text>
          <text x={x1 + colW + 10} y={yCollected + 31} className="fill-slate-600 font-mono text-[11px]">
            {collectedPct.toFixed(1)}% · {(mass.collectedTonnesYr / massDivisor).toFixed(1)} {unitMass.split('/')[0]}
          </text>

          {/* Node 1C: Uncollected */}
          <rect x={x1} y={yUncollected} width={colW} height={uncollectedH} rx={2} fill="#DC2626" />
          <text x={x1 + colW + 10} y={yUncollected + 15} className="fill-slate-900 font-sans text-xs font-semibold">
            Uncollected Residual
          </text>
          <text x={x1 + colW + 10} y={yUncollected + 29} className="fill-slate-600 font-mono text-[11px]">
            {uncollectedPct.toFixed(1)}% · {(mass.uncollectedTonnesYr / massDivisor).toFixed(1)} {unitMass.split('/')[0]}
          </text>

          {/* Right Final Fate Nodes & Labels */}
          {rightNodes.map((node) => {
            const midY = node.y + node.h / 2;
            return (
              <g key={node.id}>
                <rect x={x2} y={node.y} width={colW} height={node.h} rx={2} fill={node.color} />
                <text
                  x={x2 + colW + 10}
                  y={midY - 2}
                  className="fill-slate-900 font-sans text-[11px] font-semibold"
                >
                  {node.label}
                </text>
                <text
                  x={x2 + colW + 10}
                  y={midY + 11}
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  {node.pct.toFixed(1)}% · {node.tonnes.toFixed(1)} {unitMass.split('/')[0]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {inactiveFates.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono font-medium text-slate-700">
            Inactive Pathways: 0.0%
          </span>
          {inactiveFates.map((fate) => (
            <span
              key={fate.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-500"
            >
              <span
                className="h-2 w-2 rounded-full shrink-0 opacity-70"
                style={{ backgroundColor: fate.color }}
                aria-hidden="true"
              />
              {fate.label} ({fate.pct.toFixed(1)}%)
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
