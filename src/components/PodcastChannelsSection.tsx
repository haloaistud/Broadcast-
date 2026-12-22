import React, { useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Headphones,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Rss,
  Search,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { PodcastChannelItem, PodcastSearchResult } from '../types/studio';
import { FALLBACK_COVER_DATA_URI, formatDuration, readJsonSafe } from '../utils/format';

export const AudioLevelBars: React.FC<{ active: boolean; className?: string }> = ({
  active,
  className = '',
}) => (
  <span className={`inline-flex items-end gap-[2px] h-3.5 ${className}`} aria-hidden="true">
    <span
      className={`w-[2.5px] rounded-full transition-all ${
        active ? 'h-3 bg-indigo-400 animate-pulse' : 'h-1.5 bg-slate-500/70'
      }`}
    />
    <span
      className={`w-[2.5px] rounded-full transition-all ${
        active ? 'h-2 bg-indigo-300 animate-pulse [animation-delay:120ms]' : 'h-2.5 bg-slate-500/70'
      }`}
    />
    <span
      className={`w-[2.5px] rounded-full transition-all ${
        active ? 'h-3.5 bg-indigo-400 animate-pulse [animation-delay:240ms]' : 'h-1 bg-slate-500/70'
      }`}
    />
  </span>
);

const TOPICS: PodcastChannelItem['topic'][] = ['#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'];

interface PodcastChannelsSectionProps {
  compactHeading?: boolean;
  limitChannels?: number;
  hideAddPanel?: boolean;
}

export const PodcastChannelsSection: React.FC<PodcastChannelsSectionProps> = ({
  compactHeading = false,
  limitChannels,
  hideAddPanel = false,
}) => {
  const {
    podcastChannels,
    podcastChannelsLoading,
    podcastChannelsError,
    refreshPodcastChannels,
    addPodcastChannelSub,
    removePodcastChannelSub,
    saveChannelEpisodeToCatalog,
    isPodcastPlaying,
    activePlayingAudioUrl,
    playExternalAudio,
    cueAudioToChannel,
    activeChannel,
    notify,
  } = useStudio();

  const [expandedChannelIds, setExpandedChannelIds] = useState<Record<string, boolean>>({});
  const [visibleEpisodesByChannel, setVisibleEpisodesByChannel] = useState<Record<string, number>>({});
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [rssUrl, setRssUrl] = useState('');
  const [rssTopic, setRssTopic] = useState<PodcastChannelItem['topic']>('#Podcasts');
  const [submittingFeed, setSubmittingFeed] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PodcastSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [subscribingFeedUrl, setSubscribingFeedUrl] = useState<string | null>(null);
  const [savingEpisodeId, setSavingEpisodeId] = useState<string | null>(null);
  const [removingChannelId, setRemovingChannelId] = useState<string | null>(null);

  const displayedChannels =
    typeof limitChannels === 'number' ? podcastChannels.slice(0, limitChannels) : podcastChannels;

  const toggleExpand = (id: string) => {
    setExpandedChannelIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLoadMoreEpisodes = (id: string) => {
    setVisibleEpisodesByChannel(prev => ({ ...prev, [id]: (prev[id] || 4) + 4 }));
  };

  const handleAddRss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rssUrl.trim()) return;
    setSubmittingFeed(true);
    const ok = await addPodcastChannelSub(rssUrl.trim(), rssTopic);
    setSubmittingFeed(false);
    if (ok) {
      setRssUrl('');
      setShowAddPanel(false);
    }
  };

  const handleDirectorySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      notify('Enter at least 2 characters to search podcasts.', 'info');
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/podcast-channels/search?q=${encodeURIComponent(q)}`);
      const data = await readJsonSafe<{ results?: PodcastSearchResult[]; error?: string }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'Could not search podcast directory.');
      }
      setSearchResults(Array.isArray(data.results) ? data.results : []);
    } catch (err: any) {
      setSearchError(err?.message || 'Podcast search failed.');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSubscribeResult = async (item: PodcastSearchResult) => {
    setSubscribingFeedUrl(item.feedUrl);
    await addPodcastChannelSub(item.feedUrl, '#Podcasts');
    setSubscribingFeedUrl(null);
  };

  return (
    <section aria-label="Integrated podcast channels" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            className={`font-heading font-bold tracking-tight text-white ${
              compactHeading ? 'text-base' : 'text-lg'
            }`}
          >
            Podcast Channels
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live public RSS feeds streaming real episodes directly from their publishers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refreshPodcastChannels(true)}
            disabled={podcastChannelsLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${podcastChannelsLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {!hideAddPanel && (
            <button
              type="button"
              onClick={() => setShowAddPanel(prev => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              {showAddPanel ? 'Close' : 'Add Podcast'}
            </button>
          )}
        </div>
      </div>

      {/* Add / Discover Real Podcast Channels */}
      {!hideAddPanel && showAddPanel && (
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-5">
          <form onSubmit={handleAddRss} className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-200">
              Add by RSS or Atom feed URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Rss className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="url"
                  value={rssUrl}
                  onChange={e => setRssUrl(e.target.value)}
                  placeholder="https://example.com/podcast/rss.xml"
                  required
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400/60"
                />
              </div>
              <select
                value={rssTopic}
                onChange={e => setRssTopic(e.target.value as PodcastChannelItem['topic'])}
                className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-200 outline-none focus:border-indigo-400/60"
              >
                {TOPICS.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={submittingFeed || !rssUrl.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {submittingFeed && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Subscribe
              </button>
            </div>
          </form>

          <div className="border-t border-white/[0.06] pt-4 space-y-3">
            <form onSubmit={handleDirectorySearch} className="space-y-2">
              <label className="block text-xs font-semibold text-slate-200">
                Search public podcast directory
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search shows (e.g., science, design, music, coding)"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400/60"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:text-white disabled:opacity-50"
                >
                  {searching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Search
                </button>
              </div>
            </form>

            {searchError && <p className="text-xs text-red-400">{searchError}</p>}

            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {searchResults.map(item => {
                  const alreadyAdded = podcastChannels.some(
                    ch => ch.feedUrl.toLowerCase() === item.feedUrl.toLowerCase()
                  );
                  return (
                    <div
                      key={`${item.collectionId}-${item.feedUrl}`}
                      className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0B0F17] p-2.5"
                    >
                      <img
                        src={item.artworkUrl || FALLBACK_COVER_DATA_URI}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={e => {
                          e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                        }}
                        className="h-11 w-11 shrink-0 rounded-md object-cover bg-slate-800"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                        <p className="truncate text-[11px] text-slate-400">
                          {item.author || item.genre}
                          {item.trackCount > 0 ? ` · ${item.trackCount} eps` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded || subscribingFeedUrl === item.feedUrl}
                        onClick={() => handleSubscribeResult(item)}
                        className="shrink-0 rounded-md border border-white/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 transition hover:bg-indigo-500/15 disabled:opacity-50"
                      >
                        {alreadyAdded
                          ? 'Added'
                          : subscribingFeedUrl === item.feedUrl
                          ? 'Adding...'
                          : 'Add'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {podcastChannelsError && (
        <div className="rounded-xl border border-red-400/25 bg-[#111827] px-4 py-3 text-xs text-red-300">
          {podcastChannelsError}
        </div>
      )}

      {podcastChannelsLoading && displayedChannels.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0, 1].map(idx => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-xl border border-white/[0.06] bg-[#111827]"
            />
          ))}
        </div>
      ) : displayedChannels.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-6 text-center">
          <Headphones className="mx-auto h-6 w-6 text-slate-500" />
          <p className="mt-2 text-xs font-medium text-slate-200">No podcast channels subscribed yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Add a public RSS feed URL or search the directory to start listening.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {displayedChannels.map(channel => {
            const latest = channel.episodes[0] || null;
            const isLatestPlaying = Boolean(
              latest && isPodcastPlaying && activePlayingAudioUrl === latest.audioUrl
            );
            const isExpanded = Boolean(expandedChannelIds[channel.id]);
            const visibleCount = visibleEpisodesByChannel[channel.id] || 4;
            const visibleEpisodes = channel.episodes.slice(0, visibleCount);
            const hasMore = channel.episodes.length > visibleCount;

            return (
              <article
                key={channel.id}
                className="flex flex-col rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden"
              >
                <div className="flex gap-3.5 p-4">
                  <img
                    src={channel.artworkUrl || FALLBACK_COVER_DATA_URI}
                    alt={`${channel.title} artwork`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={e => {
                      e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                    }}
                    className="h-20 w-20 shrink-0 rounded-lg object-cover bg-slate-800 border border-white/[0.06]"
                  />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-heading text-sm font-bold text-white">
                          {channel.title}
                        </h3>
                        <p className="truncate text-[11px] text-slate-400">
                          {channel.author || 'Public RSS'} · {channel.topic}
                          {channel.episodes.length > 0 && (
                            <span className="tabular-nums"> · {channel.episodes.length} recent</span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {channel.websiteUrl && (
                          <a
                            href={channel.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Visit show website"
                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {!hideAddPanel && (
                          <button
                            type="button"
                            disabled={removingChannelId === channel.id}
                            onClick={async () => {
                              setRemovingChannelId(channel.id);
                              await removePodcastChannelSub(channel.id);
                              setRemovingChannelId(null);
                            }}
                            title="Remove channel"
                            className="rounded-md p-1.5 text-slate-500 transition hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {latest ? (
                      <div className="space-y-1">
                        <p className="line-clamp-2 text-xs font-medium text-slate-200">
                          {latest.title}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {latest.publishedAt || 'Recent'}
                          {latest.durationSeconds > 0
                            ? ` · ${formatDuration(latest.durationSeconds)}`
                            : ''}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-red-300/90">
                        {channel.error || 'No playable episodes returned by this feed.'}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {latest && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              playExternalAudio({
                                id: latest.id,
                                title: latest.title,
                                showName: channel.title,
                                audioUrl: latest.audioUrl,
                                coverUrl: latest.coverUrl || channel.artworkUrl,
                                durationSeconds: latest.durationSeconds,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              isLatestPlaying
                                ? 'bg-indigo-500 text-white'
                                : 'bg-white text-slate-950 hover:bg-slate-200'
                            }`}
                          >
                            {isLatestPlaying ? (
                              <>
                                <Pause className="h-3.5 w-3.5" />
                                Pause
                                <AudioLevelBars active className="ml-0.5" />
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5" />
                                Play Latest
                              </>
                            )}
                          </button>

                          {(() => {
                            const isLatestCued =
                              activeChannel?.cuedAudio?.audioUrl === latest.audioUrl;
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  cueAudioToChannel({
                                    id: latest.id,
                                    title: latest.title,
                                    showName: channel.title,
                                    host: channel.author || channel.title,
                                    audioUrl: latest.audioUrl,
                                    coverUrl: latest.coverUrl || channel.artworkUrl,
                                    durationSeconds: latest.durationSeconds,
                                    topic: channel.topic,
                                  })
                                }
                                title="Cue this episode onto the Main Audio Channel broadcast feed"
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                                  isLatestCued
                                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                                    : 'border-white/[0.1] bg-[#0B0F17] text-slate-200 hover:border-amber-400/40 hover:text-amber-200'
                                }`}
                              >
                                <Radio className="h-3.5 w-3.5 text-amber-400" />
                                {isLatestCued ? 'Cued' : 'Cue Audio'}
                              </button>
                            );
                          })()}
                        </>
                      )}

                      {channel.episodes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(channel.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:text-white"
                        >
                          {isExpanded ? (
                            <>
                              Hide episodes
                              <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Episodes ({channel.episodes.length})
                              <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-white/[0.06] bg-[#0B0F17]/60 divide-y divide-white/[0.05]">
                    {visibleEpisodes.map(ep => {
                      const isPlaying = isPodcastPlaying && activePlayingAudioUrl === ep.audioUrl;
                      return (
                        <div key={ep.id} className="flex items-center gap-3 px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              playExternalAudio({
                                id: ep.id,
                                title: ep.title,
                                showName: channel.title,
                                audioUrl: ep.audioUrl,
                                coverUrl: ep.coverUrl || channel.artworkUrl,
                                durationSeconds: ep.durationSeconds,
                              })
                            }
                            aria-label={isPlaying ? `Pause ${ep.title}` : `Play ${ep.title}`}
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition ${
                              isPlaying
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5 ml-0.5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-slate-200">{ep.title}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {ep.publishedAt || 'Episode'}
                              {ep.durationSeconds > 0
                                ? ` · ${formatDuration(ep.durationSeconds)}`
                                : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                cueAudioToChannel({
                                  id: ep.id,
                                  title: ep.title,
                                  showName: channel.title,
                                  host: channel.author || channel.title,
                                  audioUrl: ep.audioUrl,
                                  coverUrl: ep.coverUrl || channel.artworkUrl,
                                  durationSeconds: ep.durationSeconds,
                                  topic: channel.topic,
                                })
                              }
                              title="Cue episode to Main Audio Channel"
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition ${
                                activeChannel?.cuedAudio?.audioUrl === ep.audioUrl
                                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                                  : 'border-white/[0.08] text-slate-300 hover:border-amber-400/40 hover:text-amber-200'
                              }`}
                            >
                              <Radio className="h-3 w-3 text-amber-400" />
                              <span className="hidden sm:inline">
                                {activeChannel?.cuedAudio?.audioUrl === ep.audioUrl ? 'Cued' : 'Cue'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={savingEpisodeId === ep.id}
                              onClick={async () => {
                                setSavingEpisodeId(ep.id);
                                await saveChannelEpisodeToCatalog(channel, ep);
                                setSavingEpisodeId(null);
                              }}
                              title="Save to catalog"
                              className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2 py-1 text-[11px] text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-40 shrink-0"
                            >
                              <BookmarkPlus className="h-3 w-3" />
                              <span className="hidden sm:inline">Save</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {hasMore && (
                      <div className="px-4 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleLoadMoreEpisodes(channel.id)}
                          className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                        >
                          Load more episodes
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
