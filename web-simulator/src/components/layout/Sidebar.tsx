import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { WORKSPACE_COPY } from '../../i18n/workspaceCopy';
import { NAV_GROUPS } from './navConfig';

export function Sidebar() {
  const {
    route,
    navigate,
    lang,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    resetToBaseline,
    run,
  } = useSimulation();

  const copy = WORKSPACE_COPY[lang];
  const groupTitleMap: Record<(typeof NAV_GROUPS)[number]['title'], string> = {
    'Core Workspace': copy.navGroups.core,
    'Environmental Models': copy.navGroups.env,
    'Benchmarking & Rigor': copy.navGroups.rigor,
  };

  const warningCount = run.warnings.filter((w) => w.severity === 'critical').length;

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[#F1F5F9] border-r border-slate-200 text-slate-900 select-none">
      {/* Brand Header */}
      <div
        className={`flex items-center justify-between h-14 px-3.5 border-b border-slate-200 shrink-0 ${
          !isMobile && sidebarCollapsed ? 'justify-center px-2' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A5F] rounded-md px-1 py-1 min-w-0"
          aria-label="Go to Overview"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0D7A5F] text-white font-display font-bold text-xs tracking-tight">
            WS
          </span>
          {(isMobile || !sidebarCollapsed) && (
            <span className="font-display font-semibold text-sm tracking-tight text-slate-900 whitespace-nowrap truncate">
              {copy.topBar.brand}
            </span>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation drawer"
            className="flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          !sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed */}
      {!isMobile && sidebarCollapsed && (
        <div className="flex justify-center py-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5">
        {NAV_GROUPS.map((group) => {
          const localizedGroupTitle = groupTitleMap[group.title] ?? group.title;
          return (
            <div key={group.title}>
              {(isMobile || !sidebarCollapsed) && (
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500 tracking-tight">
                  {localizedGroupTitle}
                </div>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = route === item.route;
                  const localizedLabel = copy.routes[item.route]?.label ?? item.label;
                  return (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => navigate(item.route)}
                        title={!isMobile && sidebarCollapsed ? localizedLabel : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group flex w-full items-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A5F] ${
                          !isMobile && sidebarCollapsed
                            ? 'justify-center h-10 px-0'
                            : 'gap-2.5 px-2.5 py-2 text-left'
                        } ${
                          isActive
                            ? 'bg-white text-[#0D7A5F] font-semibold shadow-xs border border-slate-200/90'
                            : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 border border-transparent'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#0D7A5F]' : 'text-slate-500 group-hover:text-slate-800'
                          }`}
                        />
                        {(isMobile || !sidebarCollapsed) && (
                          <span className="text-[13px] leading-none whitespace-nowrap truncate">
                            {localizedLabel}
                          </span>
                        )}
                        {(isMobile || !sidebarCollapsed) &&
                          item.route === '/landfill' &&
                          warningCount > 0 && (
                            <span
                              aria-label={`${warningCount} critical alert`}
                              className="ml-auto shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold text-red-700 tabular-nums"
                            >
                              !{warningCount}
                            </span>
                          )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className={route === '/policy-lab' ? 'hidden' : 'border-t border-slate-200 p-2.5 shrink-0'}>
        {isMobile || !sidebarCollapsed ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={resetToBaseline}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {copy.sidebar.resetBau}
            </button>
            <div className="px-1 text-[11px] text-slate-500 leading-snug">
              {copy.sidebar.footerNote}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={resetToBaseline}
              aria-label={copy.sidebar.resetBau}
              title={copy.sidebar.resetBau}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar: 240px -> 64px */}
      <aside
        aria-label="Workspace sidebar"
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'w-16' : 'w-60'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile off-canvas drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full">{sidebarContent(true)}</div>
        </div>
      )}
    </>
  );
}
