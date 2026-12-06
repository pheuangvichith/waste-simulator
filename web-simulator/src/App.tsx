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
  const { route } = useSimulation();
  const isPolicyLab = route === '/policy-lab';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* Left Collapsible Sidebar (240px -> 64px) */}
      <Sidebar />

      {/* Center Column: TopBar + Main Viewport + Bottom Context Bar */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <TopBar />

        <div className="flex flex-1 min-h-0 overflow-hidden">
          <main
            className={isPolicyLab
              ? 'flex-1 overflow-y-auto min-w-0'
              : 'flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 min-w-0'}
          >
            {isPolicyLab ? (
              <Suspense
                fallback={
                  <div className="flex h-64 items-center justify-center text-sm text-slate-500">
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
