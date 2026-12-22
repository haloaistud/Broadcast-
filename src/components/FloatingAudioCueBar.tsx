import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Pause,
  Play,
  Radio,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import {
  AUDIO_CUE_PRESETS,
  type AudioCueCategory,
  type AudioCuePreset,
  playAudioCue,
  stopActiveAudioCue,
} from '../utils/audioCueEngine';
import { FALLBACK_COVER_DATA_URI } from '../utils/format';

type CueFilter = 'all' | AudioCueCategory;

export const FloatingAudioCueBar: React.FC = () => {
  const {
    activeChannel,
    triggerAudioCueOnChannel,
    lastFiredStinger,
    isPodcastPlaying,
    activePlayingAudioUrl,
    playExternalAudio,
    setPreferredMediaChannel,
    setViewerSubTab,
  } = useStudio();

  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<CueFilter>('all');
  const [selectedCueId, setSelectedCueId] = useState<string>(AUDIO_CUE_PRESETS[0].id);
  const [previewCueId, setPreviewCueId] = useState<string | null>(null);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewVolume, setPreviewVolume] = useState(80);
  const [previewMuted, setPreviewMuted] = useState(false);
  const [mergingCueId, setMergingCueId] = useState<string | null>(null);

  const rafRef = useRef<number | null>(null);
  const previewStartRef = useRef<number>(0);
  const previewDurationMsRef = useRef<number>(1500);
  const mergeFlashTimerRef = useRef<number | null>(null);

  const filteredPresets = useMemo(() => {
    if (filter === 'all') return AUDIO_CUE_PRESETS;
    return AUDIO_CUE_PRESETS.filter(p => p.category === filter);
  }, [filter]);

  const selectedPreset = useMemo(
    () => AUDIO_CUE_PRESETS.find(p => p.id === selectedCueId) || AUDIO_CUE_PRESETS[0],
    [selectedCueId]
  );

  const stopPreviewLoop = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setPreviewCueId(null);
    setPreviewProgress(0);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (mergeFlashTimerRef.current !== null) window.clearTimeout(mergeFlashTimerRef.current);
      stopActiveAudioCue();
    };
  }, []);

  const handleStopPreview = () => {
    stopActiveAudioCue();
    stopPreviewLoop();
  };

  const handlePreviewPreset = (preset: AudioCuePreset) => {
    setSelectedCueId(preset.id);

    if (previewCueId === preset.id) {
      handleStopPreview();
      return;
    }

    stopPreviewLoop();
    const effectiveVol = previewMuted ? 0 : previewVolume;
    const handle = playAudioCue(preset.id, effectiveVol);
    if (!handle) return;

    setPreviewCueId(preset.id);
    previewStartRef.current = performance.now();
    previewDurationMsRef.current = Math.max(400, preset.durationSec * 1000);

    const tick = () => {
      const elapsed = performance.now() - previewStartRef.current;
      const pct = Math.min(100, (elapsed / previewDurationMsRef.current) * 100);
      setPreviewProgress(pct);
      if (pct < 100) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    handle.done.then(() => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setPreviewCueId(current => (current === preset.id ? null : current));
      setPreviewProgress(0);
    });
  };

  const handleMergeCue = (preset: AudioCuePreset) => {
    setSelectedCueId(preset.id);
    const ok = triggerAudioCueOnChannel(preset.id, activeChannel?.id);
    if (ok) {
      setMergingCueId(preset.id);
      if (mergeFlashTimerRef.current !== null) window.clearTimeout(mergeFlashTimerRef.current);
      mergeFlashTimerRef.current = window.setTimeout(() => {
        setMergingCueId(null);
      }, Math.max(1800, Math.ceil(preset.durationSec * 1000)));
    }
  };

  const cuedEpisode = activeChannel?.cuedAudio || null;
  const isCuedEpisodePlaying = Boolean(
    cuedEpisode && isPodcastPlaying && activePlayingAudioUrl === cuedEpisode.audioUrl
  );
  const isPreviewing = Boolean(previewCueId);
  const isOnAirFlash = Boolean(
    mergingCueId || (lastFiredStinger && lastFiredStinger.channelId === activeChannel?.id)
  );
  const activeBarPct = isPreviewing ? previewProgress : isOnAirFlash ? 100 : 0;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,760px)]"
      role="region"
      aria-label="Audio cue preview and live stinger player bar"
    >
      <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0D1320]/95 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        {/* Progress rail along top edge */}
        <div className="h-[2px] w-full bg-white/[0.06]">
          <div
            className={`h-full transition-all duration-100 ${
              isOnAirFlash ? 'bg-amber-400' : 'bg-indigo-400'
            }`}
            style={{ width: `${activeBarPct}%` }}
          />
        </div>

        {/* Expandable Cue Deck Drawer */}
        {expanded && (
          <div className="border-b border-white/[0.08] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-heading text-xs font-bold text-white">
                  Broadcast Cue Deck
                </span>
                <span className="text-[11px] text-slate-400">
                  Preview locally before merging to {activeChannel?.name || 'Main Channel'}
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#080B12] p-0.5">
                {([
                  ['all', 'All (8)'],
                  ['stinger', 'Stingers'],
                  ['sfx', 'SFX'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                      filter === key
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stinger & SFX Pad Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {filteredPresets.map(preset => {
                const isSelected = selectedCueId === preset.id;
                const isPlayingPad = previewCueId === preset.id;
                const isMergingPad = mergingCueId === preset.id;

                return (
                  <div
                    key={preset.id}
                    className={`group rounded-xl border p-2.5 transition ${
                      isMergingPad
                        ? 'border-amber-400/70 bg-amber-500/15'
                        : isPlayingPad
                        ? 'border-indigo-400/70 bg-indigo-500/15'
                        : isSelected
                        ? 'border-white/25 bg-[#151D2E]'
                        : 'border-white/[0.08] bg-[#0B0F17] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePreviewPreset(preset)}
                      className="w-full text-left"
                      title={preset.description}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: preset.accent }}
                        />
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {preset.durationSec.toFixed(1)}s
                        </span>
                      </div>
                      <div className="mt-1.5 truncate text-xs font-semibold text-white">
                        {preset.shortLabel}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-400 uppercase tracking-wide">
                        {isMergingPad ? 'ON AIR' : isPlayingPad ? 'Previewing' : preset.category}
                      </div>
                    </button>

                    <div className="mt-2 flex items-center gap-1 pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => handlePreviewPreset(preset)}
                        aria-label={isPlayingPad ? `Stop preview of ${preset.label}` : `Preview ${preset.label}`}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-white/10 bg-[#0D1320] py-1 text-[10px] font-medium text-slate-200 hover:border-indigo-400/50 hover:text-white"
                      >
                        {isPlayingPad ? (
                          <Square className="h-2.5 w-2.5 text-indigo-300" />
                        ) : (
                          <Play className="h-2.5 w-2.5 text-indigo-300" />
                        )}
                        {isPlayingPad ? 'Stop' : 'Cue'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMergeCue(preset)}
                        aria-label={`Merge ${preset.label} into main stream feed`}
                        className="inline-flex items-center justify-center rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/20"
                      >
                        <Radio className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Cued Podcast Episode Strip */}
            {cuedEpisode && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={cuedEpisode.coverUrl || FALLBACK_COVER_DATA_URI}
                    alt={cuedEpisode.showName}
                    referrerPolicy="no-referrer"
                    onError={e => {
                      e.currentTarget.src = FALLBACK_COVER_DATA_URI;
                    }}
                    className="h-8 w-8 rounded-md object-cover border border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold text-amber-300 truncate">
                      {isCuedEpisodePlaying ? 'ON AIR EPISODE' : 'CUED ON AUDIO CHANNEL'} · {cuedEpisode.showName}
                    </div>
                    <div className="text-xs font-medium text-white truncate max-w-[260px] sm:max-w-[360px]">
                      {cuedEpisode.title}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      playExternalAudio({
                        id: cuedEpisode.id,
                        title: cuedEpisode.title,
                        showName: cuedEpisode.showName,
                        audioUrl: cuedEpisode.audioUrl,
                        coverUrl: cuedEpisode.coverUrl,
                        durationSeconds: cuedEpisode.durationSeconds,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    {isCuedEpisodePlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {isCuedEpisodePlaying ? 'Pause' : 'Listen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreferredMediaChannel('audio');
                      setViewerSubTab('stage');
                    }}
                    className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.06]"
                  >
                    Stage
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Compact Always-Visible Floating Bar */}
        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 sm:px-4">
          {/* Left: Selected cue info & instant preview button */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => handlePreviewPreset(selectedPreset)}
              aria-label={previewCueId === selectedPreset.id ? 'Stop audio cue preview' : `Preview ${selectedPreset.label}`}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                previewCueId === selectedPreset.id
                  ? 'bg-indigo-500 text-white shadow-[0_0_16px_rgba(99,102,241,0.5)]'
                  : 'border border-white/15 bg-[#161F33] text-indigo-300 hover:bg-indigo-600 hover:text-white'
              }`}
            >
              {previewCueId === selectedPreset.id ? (
                <Square className="h-3.5 w-3.5" />
              ) : (
                <Headphones className="h-4 w-4" />
              )}
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    isOnAirFlash
                      ? 'bg-amber-400 animate-pulse'
                      : isPreviewing
                      ? 'bg-indigo-400 animate-pulse'
                      : 'bg-slate-500'
                  }`}
                />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
                  {isOnAirFlash
                    ? 'On Air'
                    : isPreviewing
                    ? 'Previewing'
                    : 'Cue Ready'}
                </span>
                <span className="hidden sm:inline font-mono text-[10px] text-slate-500 tabular-nums">
                  {selectedPreset.durationSec.toFixed(1)}s
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(prev => !prev)}
                className="truncate text-xs font-semibold text-white hover:text-indigo-200 max-w-[150px] sm:max-w-[210px] block text-left"
              >
                {selectedPreset.label}
              </button>
            </div>
          </div>

          {/* Middle: Preview volume (hidden on very narrow screens) */}
          <div className="hidden md:flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#080B12] px-2.5 py-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewMuted(m => !m)}
              aria-label={previewMuted ? 'Unmute cue preview' : 'Mute cue preview'}
              className="text-slate-300 hover:text-white"
            >
              {previewMuted || previewVolume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-indigo-400" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={previewMuted ? 0 : previewVolume}
              onChange={e => {
                const v = Number(e.target.value);
                setPreviewVolume(v);
                if (v > 0 && previewMuted) setPreviewMuted(false);
              }}
              aria-label="Cue preview volume"
              className="w-20 accent-indigo-500"
            />
          </div>

          {/* Right: Merge to Main Feed + Expand Deck */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleMergeCue(selectedPreset)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                mergingCueId === selectedPreset.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Merge to Feed</span>
              <span className="sm:hidden">Merge</span>
            </button>

            <button
              type="button"
              onClick={() => setExpanded(prev => !prev)}
              aria-expanded={expanded}
              aria-label={expanded ? 'Collapse audio cue deck' : 'Expand audio cue deck'}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/10 bg-[#151D2E] px-2.5 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white"
            >
              <span className="hidden sm:inline">{expanded ? 'Hide Deck' : 'SFX Deck'}</span>
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
