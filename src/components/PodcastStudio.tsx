import React, { Suspense, lazy, useState } from 'react';
import {
  BookmarkPlus,
  Heart,
  ListMusic,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Radio,
  Rss,
  Search,
  Send,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { PodcastEpisode } from '../types/studio';
import { useStudio } from '../context/StudioContext';
import { UserAvatarBadge } from './UserAvatarBadge';
import {
  FALLBACK_COVER_DATA_URI,
  formatClockTime,
  formatDuration,
  formatShortMinutes,
} from '../utils/format';

const PodcastChannelsSection = lazy(() =>
  import('./PodcastChannelsSection').then(m => ({ default: m.PodcastChannelsSection }))
);
const FloatingAudioCueBar = lazy(() =>
  import('./FloatingAudioCueBar').then(m => ({ default: m.FloatingAudioCueBar }))
);

const PODCAST_TOPICS = ['all', '#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'];

export const PodcastStudio: React.FC = () => {
  const {
    episodes,
    playlists,
    podcastSummary,
    podcastSearch,
    setPodcastSearch,
    podcastTopic,
    setPodcastTopic,
    podcastSort,
    setPodcastSort,
    activePlaylistId,
    setActivePlaylistId,
    selectedEpisode,
    selectEpisode,
    isPodcastPlaying,
    podcastPositionSec,
    podcastDurationOverrideSec,
    podcastVolume,
    setPodcastVolume,
    togglePodcastPlayback,
    seekPodcast,
    toggleLikeEpisode,
    addEpisodeComment,
    createPlaylist,
    toggleEpisodeInPlaylist,
    deletePlaylist,
    setAddPodcastModalOpen,
    importPodcastRssFeed,
    cuePodcastToChannel,
    setViewerSubTab,
    hasCreatorProfile,
    openAuthModal,
  } = useStudio();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showPlaylistInput, setShowPlaylistInput] = useState(false);
  const [showRssImport, setShowRssImport] = useState(false);
  const [rssUrl, setRssUrl] = useState('');
  const [rssTopic, setRssTopic] = useState<PodcastEpisode['topic']>('#Podcasts');
  const [importingRss, setImportingRss] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [savingToPlaylistEpId, setSavingToPlaylistEpId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(8);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const ok = await createPlaylist(newPlaylistName.trim(), selectedEpisode?.id);
    if (ok) {
      setNewPlaylistName('');
      setShowPlaylistInput(false);
    }
  };

  const handleImportRss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rssUrl.trim()) return;
    setImportingRss(true);
    const ok = await importPodcastRssFeed(rssUrl.trim(), rssTopic);
    setImportingRss(false);
    if (ok) {
      setRssUrl('');
      setShowRssImport(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEpisode || !commentText.trim()) return;
    const ok = await addEpisodeComment(selectedEpisode.id, commentText);
    if (ok) setCommentText('');
  };

  const effectiveDurationSec =
    podcastDurationOverrideSec ?? selectedEpisode?.durationSeconds ?? 0;

  const progressPct =
    selectedEpisode && effectiveDurationSec > 0
      ? Math.min(100, Math.round((podcastPositionSec / effectiveDurationSec) * 100))
      : 0;

  return (
    <div className="space-y-6 pb-28">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-xl font-bold tracking-tight text-white sm:text-2xl">
            Podcast Studio & Episode Catalog
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Listen on demand, like episodes, organize saved playlists, comment with participants, or cue directly to the Audio Channel.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewerSubTab('stage')}
            className="rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06] whitespace-nowrap"
          >
            Back to Live Stage
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasCreatorProfile) {
                openAuthModal('login', 'Log in with a profile to import public podcast RSS feeds.');
                return;
              }
              setShowRssImport(prev => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
              showRssImport
                ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                : 'border-white/10 bg-[#111827] text-slate-200 hover:bg-white/[0.06]'
            }`}
          >
            <Rss className="h-3.5 w-3.5 text-amber-400" />
            Import RSS Feed
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasCreatorProfile) {
                openAuthModal('login', 'Log in with a profile to publish a podcast episode.');
                return;
              }
              setAddPodcastModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Publish Episode
          </button>
        </div>
      </div>

      {/* Collapsible Real Public RSS Feed Importer */}
      {showRssImport && (
        <form
          onSubmit={handleImportRss}
          className="rounded-xl border border-indigo-400/30 bg-[#111827] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-sm font-semibold text-white flex items-center gap-1.5">
              <Rss className="h-4 w-4 text-amber-400" />
              Import Public Podcast RSS / Atom Feed
            </h2>
            <span className="text-[11px] text-slate-400">Parses real MP3/M4A enclosures</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              required
              value={rssUrl}
              onChange={e => setRssUrl(e.target.value)}
              placeholder="https://feeds.simplecast.com/..."
              className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <select
              value={rssTopic}
              onChange={e => setRssTopic(e.target.value as PodcastEpisode['topic'])}
              aria-label="RSS import topic"
              className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {PODCAST_TOPICS.filter(t => t !== 'all').map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={importingRss}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 shrink-0"
            >
              {importingRss ? 'Importing...' : 'Import Episodes'}
            </button>
          </div>
        </form>
      )}

      {/* Real RSS Podcast Channels */}
      <Suspense
        fallback={
          <div className="h-36 animate-pulse rounded-xl border border-white/[0.06] bg-[#111827]" />
        }
      >
        <PodcastChannelsSection />
      </Suspense>

      {/* 4-KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">Total Episodes</div>
          <div className="mt-1 font-heading text-2xl font-bold text-white tabular-nums">
            {podcastSummary.totalEpisodes}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{podcastSummary.uniqueShows} active shows</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">Total Plays</div>
          <div className="mt-1 font-heading text-2xl font-bold text-white tabular-nums">
            {podcastSummary.totalPlays.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Synced across studio</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">Community Likes</div>
          <div className="mt-1 font-heading text-2xl font-bold text-rose-400 tabular-nums">
            {podcastSummary.totalLikes.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Listener endorsements</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="text-[11px] font-medium text-slate-400">Audio Archive</div>
          <div className="mt-1 font-heading text-2xl font-bold text-amber-400 tabular-nums">
            {podcastSummary.totalHours} hrs
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{playlists.length} saved playlists</div>
        </div>
      </div>

      {/* Saved Playlists Shelf */}
      <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListMusic className="h-4 w-4 text-indigo-400" />
            <h2 className="font-heading text-sm font-semibold text-white">Saved Playlists</h2>
            <span className="text-xs text-slate-500 tabular-nums">({playlists.length})</span>
          </div>
          <button
            type="button"
            onClick={() => setShowPlaylistInput(!showPlaylistInput)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25"
          >
            <Plus className="h-3.5 w-3.5 text-indigo-400" />
            New Playlist
          </button>
        </div>

        {showPlaylistInput && (
          <form onSubmit={handleCreatePlaylist} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={newPlaylistName}
              onChange={e => setNewPlaylistName(e.target.value)}
              placeholder="e.g., Late Night Engineering Mix"
              className="flex-1 min-w-[200px] rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Create & Save
            </button>
          </form>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePlaylistId('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activePlaylistId === 'all'
                ? 'bg-indigo-600 text-white'
                : 'border border-white/[0.08] bg-[#0B0F17] text-slate-300 hover:bg-white/[0.05]'
            }`}
          >
            All Catalog
          </button>
          {playlists.map(pl => {
            const active = activePlaylistId === pl.id;
            return (
              <div
                key={pl.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                  active
                    ? 'border-indigo-400/50 bg-indigo-500/20 text-white'
                    : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActivePlaylistId(active ? 'all' : pl.id)}
                  className="font-medium hover:text-white"
                >
                  {pl.name} <span className="text-slate-400 tabular-nums">({pl.episodeIds.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => deletePlaylist(pl.id)}
                  aria-label={`Delete playlist ${pl.name}`}
                  className="text-slate-500 hover:text-red-400 p-0.5"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
          {playlists.length === 0 && (
            <span className="text-xs text-slate-500">
              Create a playlist to bookmark episodes for offline-style show prep or listening queues.
            </span>
          )}
        </div>
      </div>

      {/* Main Split Grid: Catalog Table + Studio Player & Comments */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Catalog & Filters */}
        <div className="xl:col-span-7 space-y-4">
          {/* Search + Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={podcastSearch}
                onChange={e => setPodcastSearch(e.target.value)}
                placeholder="Search title, host, guest, or summary..."
                className="w-full rounded-lg border border-white/10 bg-[#111827] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={podcastTopic}
              onChange={e => setPodcastTopic(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {PODCAST_TOPICS.map(t => (
                <option key={t} value={t}>
                  {t === 'all' ? 'All Topics' : t}
                </option>
              ))}
            </select>

            <select
              value={podcastSort}
              onChange={e => setPodcastSort(e.target.value as 'newest' | 'plays' | 'likes' | 'duration')}
              className="rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="plays">Most Played</option>
              <option value="likes">Most Liked</option>
              <option value="duration">Longest Duration</option>
            </select>
          </div>

          {/* Episodes Table */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]">
            {episodes.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-slate-300">
                  {podcastSearch || podcastTopic !== 'all' || activePlaylistId !== 'all'
                    ? 'No episodes match your current search or playlist filter.'
                    : 'Your saved catalog is empty. Import episodes from a public RSS feed, save from a channel above, or publish your own episode.'}
                </p>
                {!podcastSearch && podcastTopic === 'all' && activePlaylistId === 'all' && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!hasCreatorProfile) {
                          openAuthModal('login', 'Sign in to import a public RSS feed.');
                          return;
                        }
                        setShowRssImport(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/40"
                    >
                      <Rss className="h-3.5 w-3.5 text-amber-400" />
                      Import RSS Feed
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!hasCreatorProfile) {
                          openAuthModal('login', 'Sign in to publish an episode.');
                          return;
                        }
                        setAddPodcastModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Publish / Record Episode
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {episodes.slice(0, visibleCount).map(ep => {
                  const isSelected = selectedEpisode?.id === ep.id;
                  const isPlayingThis = isSelected && isPodcastPlaying;
                  const commentCount = ep.comments?.length || 0;

                  return (
                    <div
                      key={ep.id}
                      onClick={() => selectEpisode(ep)}
                      className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 cursor-pointer transition ${
                        isSelected ? 'bg-indigo-500/10' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0F17]">
                          <img
                            src={ep.coverUrl}
                            alt={ep.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={e => {
                              e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                            }}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-medium text-indigo-300">{ep.showName}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">#{ep.episodeNumber}</span>
                            <span>·</span>
                            <span>{ep.topic}</span>
                          </div>
                          <div className="truncate text-xs font-semibold text-white mt-0.5">
                            {ep.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                            {ep.host} with {ep.guest} · {formatShortMinutes(ep.durationSeconds)} ·{' '}
                            <span className="tabular-nums">{ep.plays.toLocaleString()} plays</span> ·{' '}
                            <span className={ep.audioUrl ? 'text-emerald-400' : 'text-slate-500'}>
                              {ep.audioUrl ? 'Audio Ready' : 'Notes Only'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1.5 shrink-0 self-end sm:self-center"
                        onClick={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => toggleLikeEpisode(ep.id)}
                          aria-label={`Like ${ep.title}`}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition tabular-nums ${
                            ep.likedByMe
                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                              : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${ep.likedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
                          {ep.likes || 0}
                        </button>

                        <button
                          type="button"
                          onClick={() => selectEpisode(ep)}
                          aria-label="Open comments"
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] px-2 py-1.5 text-[11px] text-slate-400 hover:text-white tabular-nums"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          {commentCount}
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setSavingToPlaylistEpId(savingToPlaylistEpId === ep.id ? null : ep.id)
                            }
                            aria-label="Save to playlist"
                            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0B0F17] p-1.5 text-slate-400 hover:text-white"
                          >
                            <BookmarkPlus className="h-3.5 w-3.5" />
                          </button>

                          {savingToPlaylistEpId === ep.id && (
                            <div className="absolute right-0 bottom-full mb-1.5 z-30 w-52 rounded-lg border border-white/15 bg-[#161E2E] p-2 shadow-xl">
                              <div className="px-2 py-1 text-[10px] font-semibold text-slate-400">
                                Save to playlist
                              </div>
                              {playlists.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSavingToPlaylistEpId(null);
                                    setShowPlaylistInput(true);
                                  }}
                                  className="mt-1 w-full rounded px-2 py-1.5 text-left text-xs text-indigo-300 hover:bg-white/[0.06]"
                                >
                                  + Create first playlist
                                </button>
                              ) : (
                                <div className="mt-1 space-y-1 max-h-40 overflow-y-auto">
                                  {playlists.map(pl => {
                                    const inPl = pl.episodeIds.includes(ep.id);
                                    return (
                                      <button
                                        key={pl.id}
                                        type="button"
                                        onClick={() => {
                                          toggleEpisodeInPlaylist(pl.id, ep.id);
                                          setSavingToPlaylistEpId(null);
                                        }}
                                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                                      >
                                        <span className="truncate">{pl.name}</span>
                                        <span className="text-[10px] text-indigo-400">
                                          {inPl ? 'Saved' : 'Add'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => togglePodcastPlayback(ep)}
                          aria-label={isPlayingThis ? 'Pause episode' : 'Play episode'}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-500"
                        >
                          {isPlayingThis ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {episodes.length > visibleCount && (
                  <div className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount(prev => prev + 8)}
                      className="rounded-lg border border-white/[0.08] bg-[#0B0F17] px-4 py-1.5 text-xs font-medium text-indigo-300 transition hover:border-white/20 hover:text-indigo-200"
                    >
                      Load more ({episodes.length - visibleCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Studio Player, Chapters, Transcript & Episode Comments */}
        <div className="xl:col-span-5 space-y-4">
          {selectedEpisode ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-5 space-y-5">
              {/* Episode Header */}
              <div className="flex items-start gap-4">
                <img
                  src={selectedEpisode.coverUrl}
                  alt={selectedEpisode.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={e => {
                    e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                  }}
                  className="h-20 w-20 shrink-0 rounded-xl border border-white/10 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-indigo-300">
                    {selectedEpisode.showName} · Episode #{selectedEpisode.episodeNumber}
                  </div>
                  <h2 className="mt-1 font-heading text-base font-bold text-white leading-snug">
                    {selectedEpisode.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Host: {selectedEpisode.host} · Guest: {selectedEpisode.guest}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">{selectedEpisode.summary}</p>

              {/* Playback Scrubber */}
              <div className="rounded-lg border border-white/[0.07] bg-[#0B0F17] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => togglePodcastPlayback(selectedEpisode)}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    {isPodcastPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {isPodcastPlaying ? 'Pause Studio Feed' : 'Play Episode'}
                  </button>

                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Volume2 className="h-3.5 w-3.5" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={podcastVolume}
                      onChange={e => setPodcastVolume(Number(e.target.value))}
                      aria-label="Podcast studio volume"
                      className="w-20 accent-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, effectiveDurationSec)}
                    value={Math.min(podcastPositionSec, Math.max(1, effectiveDurationSec))}
                    onChange={e => seekPodcast(Number(e.target.value))}
                    aria-label="Seek episode position"
                    className="w-full accent-indigo-500"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                    <span>{formatDuration(podcastPositionSec)}</span>
                    <span>{progressPct}%</span>
                    <span>{formatDuration(effectiveDurationSec)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => toggleLikeEpisode(selectedEpisode.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      selectedEpisode.likedByMe
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : 'border-white/10 text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${selectedEpisode.likedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
                    Like ({selectedEpisode.likes || 0})
                  </button>

                  <button
                    type="button"
                    onClick={() => cuePodcastToChannel(selectedEpisode.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    Cue to Audio Channel
                  </button>
                </div>
              </div>

              {/* Chapters */}
              <div>
                <h3 className="text-[11px] font-semibold text-slate-400 mb-2">
                  Chapters
                </h3>
                <div className="space-y-1">
                  {selectedEpisode.chapters.map(ch => (
                    <button
                      key={`${ch.timeSec}-${ch.label}`}
                      type="button"
                      onClick={() => seekPodcast(ch.timeSec)}
                      className="flex w-full items-center justify-between rounded-lg border border-white/[0.05] bg-[#0B0F17]/70 px-3 py-1.5 text-left text-xs text-slate-300 hover:border-indigo-400/30 hover:text-white"
                    >
                      <span className="truncate pr-2">{ch.label}</span>
                      <span className="font-mono text-[11px] text-indigo-300 tabular-nums shrink-0">
                        {formatDuration(ch.timeSec)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Transcript Excerpt */}
              <div className="rounded-lg border border-white/[0.06] bg-[#0B0F17]/70 p-3">
                <div className="text-[11px] font-semibold text-slate-400 mb-1">
                  Transcript excerpt
                </div>
                <p className="text-xs italic leading-relaxed text-slate-300">
                  “{selectedEpisode.transcriptExcerpt}”
                </p>
              </div>

              {/* Episode Comments Thread */}
              <div className="border-t border-white/[0.08] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-indigo-400" />
                    Episode Discussion ({selectedEpisode.comments?.length || 0})
                  </h3>
                </div>

                <form onSubmit={handlePostComment} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={400}
                    value={commentText}
                    onChange={e => setCommentText(e.target.value)}
                    placeholder="Add a timestamp note or comment..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Post episode comment"
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Post
                  </button>
                </form>

                <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {(!selectedEpisode.comments || selectedEpisode.comments.length === 0) ? (
                    <p className="text-xs text-slate-500 py-2">
                      No comments yet on this episode. Share your studio notes above.
                    </p>
                  ) : (
                    selectedEpisode.comments.map(comment => (
                      <div
                        key={comment.id}
                        className="rounded-lg border border-white/[0.06] bg-[#0B0F17]/80 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <UserAvatarBadge
                            profileId={comment.authorId}
                            name={comment.authorName}
                            avatarColor={comment.authorAvatarColor}
                            size="sm"
                          />
                          <span className="text-[10px] text-slate-500 tabular-nums">
                            {formatClockTime(comment.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-300 leading-relaxed pl-7">
                          {comment.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-8 text-center text-xs text-slate-400">
              Select an episode from the catalog to open playback, chapters, and comments.
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Floating Audio Cue Preview & Live Stinger Player Bar */}
      <Suspense fallback={null}>
        <FloatingAudioCueBar />
      </Suspense>
    </div>
  );
};
