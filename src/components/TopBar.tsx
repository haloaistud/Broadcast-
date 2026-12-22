import React from 'react';
import { HelpCircle, Lock, Menu, Radio, Shield, Tv, User } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { FALLBACK_COVER_DATA_URI, getInitials } from '../utils/format';

export const TopBar: React.FC = () => {
  const {
    viewMode,
    viewerSubTab,
    setViewerSubTab,
    setRole,
    drawerOpen,
    setDrawerOpen,
    hasCreatorProfile,
    authUser,
    openAuthModal,
    openUserProfile,
    logoutAccount,
    channels,
    activeChannel,
    helpWidgetOpen,
    setHelpWidgetOpen,
  } = useStudio();

  const liveChannelsCount = channels.filter(c => c.isLive).length;
  const anyLive = liveChannelsCount > 0;

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-white/[0.08] bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-4 px-4 lg:px-6">
        {/* Left Zone: Brand Wordmark + Live Status */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(!drawerOpen)}
            aria-label="Toggle channel directory"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111827] text-slate-300 transition hover:border-white/20 hover:text-white"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setRole('viewer');
              setViewerSubTab('stage');
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <img
              src="/images/superstar_app_icon_1784839923418.jpg"
              alt="Superstar Broadcast Hub"
              referrerPolicy="no-referrer"
              onError={e => {
                e.currentTarget.src = FALLBACK_COVER_DATA_URI;
              }}
              className="h-8 w-8 rounded-lg border border-white/10 object-cover"
            />
            <span className="font-heading text-sm font-bold tracking-tight text-white sm:text-base">
              Superstar Hub
            </span>
          </button>

          {anyLive && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-red-400 whitespace-nowrap shrink-0 pl-2 border-l border-white/10">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              <span className="tabular-nums">{liveChannelsCount} Live</span>
            </span>
          )}
          {!anyLive && activeChannel && (
            <span className="hidden md:inline-block text-xs text-slate-400 whitespace-nowrap shrink-0 pl-2 border-l border-white/10">
              {activeChannel.name}
            </span>
          )}
        </div>

        {/* Center Zone: concise single-line nav links */}
        <nav aria-label="Primary studio navigation" className="hidden md:flex items-center gap-6 lg:gap-8">
          <button
            type="button"
            onClick={() => {
              setRole('viewer');
              setViewerSubTab('stage');
            }}
            className={`py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition border-b-2 ${
              viewMode === 'viewer' && (viewerSubTab === 'stage' || viewerSubTab === 'multiview')
                ? 'border-indigo-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Tv className="h-3.5 w-3.5" />
              Watch
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRole('viewer');
              setViewerSubTab('podcasts');
            }}
            className={`py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition border-b-2 ${
              viewMode === 'viewer' && viewerSubTab === 'podcasts'
                ? 'border-indigo-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Podcasts
          </button>

          <button
            type="button"
            onClick={() => setRole('broadcaster')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition ${
              viewMode === 'broadcaster'
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/30'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5" />
              Broadcaster
              {!hasCreatorProfile && <Lock className="h-3 w-3 text-amber-400" />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setRole('admin')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition ${
              viewMode === 'admin'
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/30'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5" />
              Admin
              {!hasCreatorProfile && <Lock className="h-3 w-3 text-amber-400" />}
            </span>
          </button>
        </nav>

        {/* Right Zone: Optional Help trigger + Account / Profile CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHelpWidgetOpen(!helpWidgetOpen)}
            aria-label="Toggle help guide"
            title="Help & quick guide"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition shrink-0 ${
              helpWidgetOpen
                ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                : 'border-white/[0.08] bg-[#111827] text-slate-400 hover:border-white/20 hover:text-white'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          {authUser ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openUserProfile(authUser.id)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/20 whitespace-nowrap shrink-0"
              >
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold text-white"
                  style={{ backgroundColor: authUser.avatarColor || '#6366f1' }}
                >
                  {getInitials(authUser.displayName)}
                </span>
                <span className="hidden sm:inline max-w-[120px] truncate">{authUser.displayName || 'Creator'}</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('profile')}
                className="hidden sm:inline-flex rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.05] hover:text-white whitespace-nowrap shrink-0"
              >
                Edit Profile
              </button>
              <button
                type="button"
                onClick={logoutAccount}
                className="rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:text-white whitespace-nowrap shrink-0"
              >
                Log out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login', 'Log in or create a creator profile to unlock Broadcaster and Admin channels.')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 whitespace-nowrap shrink-0"
            >
              <User className="h-3.5 w-3.5" />
              Log In / Join
            </button>
          )}
        </div>
      </div>

      {/* Mobile secondary bar for view switching */}
      <div className="flex md:hidden items-center justify-between border-t border-white/[0.06] bg-[#0B0F17] px-3 py-1.5 gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setRole('viewer');
            setViewerSubTab('stage');
          }}
          className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
            viewMode === 'viewer' && (viewerSubTab === 'stage' || viewerSubTab === 'multiview')
              ? 'bg-white/10 text-white'
              : 'text-slate-400'
          }`}
        >
          Watch
        </button>
        <button
          type="button"
          onClick={() => {
            setRole('viewer');
            setViewerSubTab('podcasts');
          }}
          className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
            viewMode === 'viewer' && viewerSubTab === 'podcasts' ? 'bg-white/10 text-white' : 'text-slate-400'
          }`}
        >
          Podcasts
        </button>
        <button
          type="button"
          onClick={() => setRole('broadcaster')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
            viewMode === 'broadcaster' ? 'bg-indigo-500/20 text-indigo-200' : 'text-slate-400'
          }`}
        >
          Broadcaster {!hasCreatorProfile && <Lock className="h-3 w-3 text-amber-400" />}
        </button>
        <button
          type="button"
          onClick={() => setRole('admin')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap shrink-0 ${
            viewMode === 'admin' ? 'bg-indigo-500/20 text-indigo-200' : 'text-slate-400'
          }`}
        >
          Admin {!hasCreatorProfile && <Lock className="h-3 w-3 text-amber-400" />}
        </button>
      </div>
    </header>
  );
};
