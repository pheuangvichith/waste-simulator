import { lazy, Suspense } from 'react';
import { SimulationProvider, useSimulation } from './context/SimulationContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { InspectorDrawer } from './components/layout/InspectorDrawer';
import { BottomContextBar } from './components/layout/BottomContextBar';
import { CommandModal } from './components/layout/CommandModal';
import { OverviewPage } from './pages/OverviewPage';
import { SpatialExplorerPage } from './pages/SpatialExplorerPage';
import { GhgTrajectoryPage } from './pages/GhgTrajectoryPage';
import { LandfillMassFlowPage } from './pages/LandfillMassFlowPage';
import { AirQualityPage } from './pages/AirQualityPage';
import { CrossRegionalPage } from './pages/CrossRegionalPage';
import { ScenarioMatrixPage } from './pages/ScenarioMatrixPage';
import { MethodologyPage } from './pages/MethodologyPage';

const PolicyLabApp = lazy(() => import('./policy-lab/App'));

// Dark styling for the shared workspace Sidebar and TopBar.
const darkWorkspaceChrome = [
  "[&_:is(.bg-white,[class*='#F1F5F9'])]:bg-slate-900",
  '[&_:is(.bg-slate-50,.bg-slate-100)]:bg-slate-800',
  "[&_:is(.border-slate-200,.border-slate-300,[class~='border-slate-200/90'])]:border-slate-700",
  '[&_:is(.text-slate-900,.text-slate-800)]:text-slate-100',
  '[&_:is(.text-slate-400,.text-slate-500,.text-slate-600,.text-slate-700)]:text-slate-300',
  '[&_button:hover]:bg-slate-700 [&_button:hover]:text-slate-100',
  '[&_button[aria-pressed=true]]:bg-slate-700',
  '[&_button[aria-current=page]]:bg-slate-800 [&_button[aria-current=page]]:text-emerald-300',
  '[&_button[aria-current=page]_svg]:text-emerald-300 [&_.text-red-700]:text-red-400',
].join(' ');

function WorkspaceRouter() {
  const { route } = useSimulation();

  switch (route) {
    case '/spatial':
      return <SpatialExplorerPage />;
    case '/ghg':
      return <GhgTrajectoryPage />;
    case '/landfill':
      return <LandfillMassFlowPage />;
    case '/air-quality':
      return <AirQualityPage />;
    case '/benchmark':
      return <CrossRegionalPage />;
    case '/scenarios':
      return <ScenarioMatrixPage />;
    case '/methodology':
      return <MethodologyPage />;
    case '/':
    default:
      return <OverviewPage />;
  }
}

function AppShell() {
  const { route, policyLabPresentationMode, policyLabDarkMode } = useSimulation();
  const isPolicyLab = route === '/policy-lab';
  const isPresenting = isPolicyLab && policyLabPresentationMode;
  const isDark = isPolicyLab && policyLabDarkMode;
  const chromeClassName = isDark ? `contents ${darkWorkspaceChrome}` : 'contents';

  return (
    <div className={`flex h-screen w-screen overflow-hidden ${isDark ? 'dark bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-[#0F172A]'}`}>
      {/* Left Collapsible Sidebar (240px -> 64px) */}
      {!isPresenting && (
        <div className={chromeClassName}>
          <Sidebar />
        </div>
      )}

      {/* Center Column: TopBar + Main Viewport + Bottom Context Bar */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {!isPresenting && (
          <div className={chromeClassName}>
            <TopBar />
          </div>
        )}

        <div className="flex flex-1 min-h-0 overflow-hidden">
          <main
            className={isPolicyLab
              ? 'flex-1 overflow-y-auto min-w-0 scroll-pt-6 sm:scroll-pt-0'
              : 'flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 min-w-0'}
          >
            {isPolicyLab ? (
              <Suspense
                fallback={
                  <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-300">
                    Loading Policy Lab…
                  </div>
                }
              >
                <PolicyLabApp />
              </Suspense>
            ) : (
              <div className="mx-auto max-w-6xl">
                <WorkspaceRouter />
              </div>
            )}
          </main>

          {/* Right Contextual Inspector Drawer */}
          {!isPolicyLab && <InspectorDrawer />}
        </div>

        {/* Bottom Simulation Context & Timeline Bar */}
        {!isPolicyLab && <BottomContextBar />}
      </div>

      {/* Quick Jump Command Modal (Cmd/Ctrl+K) */}
      <CommandModal />
    </div>
  );
}

export default function App() {
  return (
    <SimulationProvider>
      <AppShell />
    </SimulationProvider>
  );
}
