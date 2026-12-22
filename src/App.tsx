import React, { Suspense, lazy } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { StudioProvider, useStudio } from './context/StudioContext';
import { TopBar } from './components/TopBar';
import { ViewerStage } from './components/ViewerStage';
import { InviteWelcomeBanner } from './components/InviteWelcomeBanner';
import { ToastContainer } from './components/ToastContainer';
import { ErrorBoundary } from './components/ErrorBoundary';

const HelpWidget = lazy(() =>
  import('./components/HelpWidget').then((m) => ({ default: m.HelpWidget }))
);
const SidebarDrawer = lazy(() =>
  import('./components/SidebarDrawer').then((m) => ({ default: m.SidebarDrawer }))
);
const AuthProfileModal = lazy(() =>
  import('./components/AuthProfileModal').then((m) => ({ default: m.AuthProfileModal }))
);
const PublicProfileModal = lazy(() =>
  import('./components/PublicProfileModal').then((m) => ({ default: m.PublicProfileModal }))
);
const AddPodcastModal = lazy(() =>
  import('./components/AddPodcastModal').then((m) => ({ default: m.AddPodcastModal }))
);
const InvitePromoModal = lazy(() =>
  import('./components/InvitePromoModal').then((m) => ({ default: m.InvitePromoModal }))
);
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
const UxTipCard = lazy(() =>
  import('./components/UxTipCard').then((m) => ({ default: m.UxTipCard }))
);

const ViewFallback: React.FC = () => (
  <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-white/10 bg-[#111827] text-xs font-medium text-slate-400">
    Loading studio workspace...
  </div>
);

const StudioShell: React.FC = () => {
  const {
    viewMode,
    viewerSubTab,
    setRole,
    setViewerSubTab,
    hasCreatorProfile,
    openAuthModal,
    connected,
    hasConnectedOnce,
    isBrowserOnline,
    connectionError,
    reconnectSocket,
  } = useStudio();

  const showConnectionBanner =
    !isBrowserOnline || (!connected && hasConnectedOnce) || Boolean(connectionError);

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
      <Suspense fallback={null}>
        <SidebarDrawer />
      </Suspense>
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 lg:px-6">
        {showConnectionBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-400/25 bg-[#111827] px-4 py-2.5 text-xs text-slate-200"
          >
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="h-4 w-4 text-red-400 shrink-0" />
              <span className="break-words">
                {!isBrowserOnline
                  ? 'You appear to be offline. Live updates will resume when your connection returns.'
                  : connectionError || 'Disconnected from the live studio server. Reconnecting...'}
              </span>
            </div>
            <button
              type="button"
              onClick={reconnectSocket}
              disabled={!isBrowserOnline}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1 text-xs font-medium text-white hover:bg-white/[0.06] disabled:opacity-45 shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              Reconnect
            </button>
          </div>
        )}
        <InviteWelcomeBanner />
        <ErrorBoundary
          compact
          resetKey={`${viewMode}:${viewerSubTab}`}
          title="Workspace Error"
          onReset={() => {
            setRole('viewer');
            setViewerSubTab('stage');
          }}
        >
          <Suspense fallback={<ViewFallback />}>{renderMainContent()}</Suspense>
        </ErrorBoundary>
      </main>
      <Suspense fallback={null}>
        <AuthProfileModal />
        <PublicProfileModal />
        <AddPodcastModal />
        <InvitePromoModal />
        <HelpWidget />
        <UxTipCard />
      </Suspense>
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
