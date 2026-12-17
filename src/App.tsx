import React, { Suspense, lazy } from 'react';
import { MotionConfig } from 'motion/react';
import { StudioProvider, useStudio } from './context/StudioContext';
import { TopBar } from './components/TopBar';
import { SidebarDrawer } from './components/SidebarDrawer';
import { ViewerStage } from './components/ViewerStage';
import { AuthProfileModal } from './components/AuthProfileModal';
import { PublicProfileModal } from './components/PublicProfileModal';
import { AddPodcastModal } from './components/AddPodcastModal';
import { ToastContainer } from './components/ToastContainer';
import { ErrorBoundary } from './components/ErrorBoundary';

const MultiviewGrid = lazy(() =>
  import('./components/MultiviewGrid').then((m) => ({ default: m.MultiviewGrid }))
);
const PodcastStudio = lazy(() =>
  import('./components/PodcastStudio').then((m) => ({ default: m.PodcastStudio }))
);
const BroadcasterStudio = lazy(() =>
  import('./components/BroadcasterStudio').then((m) => ({ default: m.BroadcasterStudio }))
);
const AdminConsole = lazy(() =>
  import('./components/AdminConsole').then((m) => ({ default: m.AdminConsole }))
);

const ViewFallback: React.FC = () => (
  <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-white/10 bg-[#111827] text-xs font-medium text-slate-400">
    Loading studio workspace...
  </div>
);

const StudioShell: React.FC = () => {
  const { viewMode, viewerSubTab, hasCreatorProfile, openAuthModal } = useStudio();

  const renderMainContent = () => {
    if (viewMode === 'broadcaster') {
      if (!hasCreatorProfile) {
        return (
          <div className="mx-auto max-w-md rounded-xl border border-white/10 bg-[#111827] p-6 text-center mt-10">
            <h2 className="font-heading text-lg font-bold text-white">Creator Profile Required</h2>
            <p className="mt-2 text-xs text-slate-400">
              Sign in and complete your creator profile to open the Broadcaster Studio.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal('login', 'Sign in to access Broadcaster Studio.')}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Log In / Create Profile
            </button>
          </div>
        );
      }
      return <BroadcasterStudio />;
    }

    if (viewMode === 'admin') {
      if (!hasCreatorProfile) {
        return (
          <div className="mx-auto max-w-md rounded-xl border border-white/10 bg-[#111827] p-6 text-center mt-10">
            <h2 className="font-heading text-lg font-bold text-white">Admin Access Locked</h2>
            <p className="mt-2 text-xs text-slate-400">
              Sign in and complete your creator profile to view platform telemetry and moderation tools.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal('login', 'Sign in to access the Admin Console.')}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Log In / Create Profile
            </button>
          </div>
        );
      }
      return <AdminConsole />;
    }

    if (viewerSubTab === 'multiview') {
      return <MultiviewGrid />;
    }
    if (viewerSubTab === 'podcasts') {
      return <PodcastStudio />;
    }
    return <ViewerStage />;
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      <TopBar />
      <SidebarDrawer />
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 lg:px-6">
        <Suspense fallback={<ViewFallback />}>{renderMainContent()}</Suspense>
      </main>
      <AuthProfileModal />
      <PublicProfileModal />
      <AddPodcastModal />
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <StudioProvider>
          <StudioShell />
        </StudioProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
};

export default App;
