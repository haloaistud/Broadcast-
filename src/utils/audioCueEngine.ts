export type AudioCueCategory = 'stinger' | 'sfx';

export interface AudioCuePreset {
  id: string;
  label: string;
  shortLabel: string;
  category: AudioCueCategory;
  durationSec: number;
  description: string;
  accent: string;
}

export const AUDIO_CUE_PRESETS: readonly AudioCuePreset[] = [
  {
    id: 'intro-hit',
    label: 'Live Intro Stinger',
    shortLabel: 'Intro',
    category: 'stinger',
    durationSec: 2.2,
    description: 'Warm rising broadcast chord hit to open a segment.',
    accent: '#6366f1',
  },
  {
    id: 'airhorn',
    label: 'Airhorn Drop',
    shortLabel: 'Airhorn',
    category: 'sfx',
    durationSec: 1.5,
    description: 'Triple-stacked urban radio horn drop for hype moments.',
    accent: '#f59e0b',
  },
  {
    id: 'news-chime',
    label: 'Broadcast Cue Chime',
    shortLabel: 'Chime',
    category: 'stinger',
    durationSec: 1.6,
    description: 'Crisp three-tone studio bell for breaking headlines.',
    accent: '#0ea5e9',
  },
  {
    id: 'bass-drop',
    label: 'Sub Bass Drop',
    shortLabel: 'Bass',
    category: 'sfx',
    durationSec: 1.3,
    description: 'Punchy pitch-falling sub sweep for dramatic transitions.',
    accent: '#a855f7',
  },
  {
    id: 'transition-whoosh',
    label: 'Sweep Transition',
    shortLabel: 'Whoosh',
    category: 'stinger',
    durationSec: 1.1,
    description: 'Filtered air sweep to bridge podcast clips into live talk.',
    accent: '#14b8a6',
  },
  {
    id: 'applause',
    label: 'Crowd Applause',
    shortLabel: 'Applause',
    category: 'sfx',
    durationSec: 2.4,
    description: 'Studio audience swell for guest intros and shout-outs.',
    accent: '#10b981',
  },
  {
    id: 'rimshot',
    label: 'Rimshot Punchline',
    shortLabel: 'Rimshot',
    category: 'sfx',
    durationSec: 1.1,
    description: 'Classic ba-dum-tss cue for jokes and hot takes.',
    accent: '#ec4899',
  },
  {
    id: 'countdown-beep',
    label: 'On-Air Countdown',
    shortLabel: 'Countdown',
    category: 'stinger',
    durationSec: 2.0,
    description: '3-2-1 cue pips ending on a crisp go-live tone.',
    accent: '#ef4444',
  },
] as const;

export const AUDIO_CUE_PRESET_MAP: Record<string, AudioCuePreset> = Object.fromEntries(
  AUDIO_CUE_PRESETS.map(p => [p.id, p])
);

export function getAudioCuePreset(id: string): AudioCuePreset | undefined {
  return AUDIO_CUE_PRESET_MAP[id];
}

export interface ActiveCueHandle {
  cueId: string;
  stop: () => void;
  done: Promise<void>;
}

let sharedCtx: AudioContext | null = null;
let currentHandle: ActiveCueHandle | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleIntroHit(ctx: AudioContext, master: GainNode, t0: number): number {
  const notes = [261.63, 329.63, 392.0, 523.25];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq * 0.98, t0 + idx * 0.045);
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + idx * 0.045 + 0.14);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, t0);
    filter.frequency.exponentialRampToValueAtTime(3400, t0 + 0.35);
    filter.frequency.exponentialRampToValueAtTime(900, t0 + 2.1);

    gain.gain.setValueAtTime(0.0001, t0 + idx * 0.045);
    gain.gain.linearRampToValueAtTime(0.16, t0 + idx * 0.045 + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(t0 + idx * 0.045);
    osc.stop(t0 + 2.2);
  });
  // Sub warmth
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(130.81, t0);
  subGain.gain.setValueAtTime(0.0001, t0);
  subGain.gain.linearRampToValueAtTime(0.28, t0 + 0.06);
  subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.0);
  sub.connect(subGain);
  subGain.connect(master);
  sub.start(t0);
  sub.stop(t0 + 2.05);
  return 2.2;
}

function scheduleAirhorn(ctx: AudioContext, master: GainNode, t0: number): number {
  const bursts = [
    { start: 0, dur: 0.24 },
    { start: 0.28, dur: 0.24 },
    { start: 0.56, dur: 0.9 },
  ];
  const freqs = [466.16, 472.0, 587.33, 932.33];
  bursts.forEach(burst => {
    const start = t0 + burst.start;
    const end = start + burst.dur;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 1.015, start);
      osc.frequency.exponentialRampToValueAtTime(f, start + 0.04);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, start);
      filter.Q.setValueAtTime(1.2, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(i === 3 ? 0.08 : 0.14, start + 0.015);
      gain.gain.setValueAtTime(i === 3 ? 0.07 : 0.12, end - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(end + 0.02);
    });
  });
  return 1.5;
}

function scheduleNewsChime(ctx: AudioContext, master: GainNode, t0: number): number {
  const chimeNotes = [
    { freq: 587.33, delay: 0, dur: 0.95 },
    { freq: 783.99, delay: 0.2, dur: 1.05 },
    { freq: 1046.5, delay: 0.4, dur: 1.15 },
  ];
  chimeNotes.forEach(n => {
    const start = t0 + n.delay;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, start);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(n.freq * 2, start);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.06, start);
    overGain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur * 0.6);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.28, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(master);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + n.dur + 0.02);
    overtone.stop(start + n.dur + 0.02);
  });
  return 1.6;
}

function scheduleBassDrop(ctx: AudioContext, master: GainNode, t0: number): number {
  const osc = ctx.createOscillator();
  const punch = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, t0);
  osc.frequency.exponentialRampToValueAtTime(34, t0 + 1.15);

  punch.type = 'triangle';
  punch.frequency.setValueAtTime(330, t0);
  punch.frequency.exponentialRampToValueAtTime(55, t0 + 0.35);

  const punchGain = ctx.createGain();
  punchGain.gain.setValueAtTime(0.22, t0);
  punchGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(0.55, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);

  osc.connect(gain);
  punch.connect(punchGain);
  punchGain.connect(master);
  gain.connect(master);

  osc.start(t0);
  punch.start(t0);
  osc.stop(t0 + 1.3);
  punch.stop(t0 + 0.42);
  return 1.3;
}

function scheduleTransitionWhoosh(ctx: AudioContext, master: GainNode, t0: number): number {
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, 1.1);
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(220, t0);
  filter.frequency.exponentialRampToValueAtTime(2600, t0 + 0.45);
  filter.frequency.exponentialRampToValueAtTime(360, t0 + 1.05);
  filter.Q.setValueAtTime(2.4, t0);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(0.45, t0 + 0.38);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.08);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
  src.stop(t0 + 1.1);
  return 1.1;
}

function scheduleApplause(ctx: AudioContext, master: GainNode, t0: number): number {
  const noiseBuf = createNoiseBuffer(ctx, 2.4);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.setValueAtTime(1650, t0);
  band.Q.setValueAtTime(0.65, t0);

  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0.0001, t0);
  bedGain.gain.linearRampToValueAtTime(0.24, t0 + 0.35);
  bedGain.gain.setValueAtTime(0.22, t0 + 1.3);
  bedGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.38);

  src.connect(band);
  band.connect(bedGain);
  bedGain.connect(master);
  src.start(t0);
  src.stop(t0 + 2.4);

  // Rhythmic clap transients for realistic crowd texture
  for (let i = 0; i < 18; i++) {
    const clapTime = t0 + 0.08 + Math.random() * 1.9;
    const clap = ctx.createBufferSource();
    clap.buffer = createNoiseBuffer(ctx, 0.045);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(950 + Math.random() * 900, clapTime);
    const cg = ctx.createGain();
    const peak = 0.08 + Math.random() * 0.1;
    cg.gain.setValueAtTime(peak, clapTime);
    cg.gain.exponentialRampToValueAtTime(0.0001, clapTime + 0.04);
    clap.connect(hp);
    hp.connect(cg);
    cg.connect(master);
    clap.start(clapTime);
    clap.stop(clapTime + 0.045);
  }
  return 2.4;
}

function scheduleRimshot(ctx: AudioContext, master: GainNode, t0: number): number {
  const triggerSnare = (time: number, gainPeak: number) => {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainPeak, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 0.14);
  };

  const triggerTom = (time: number, startFreq: number, endFreq: number) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.12);
    g.gain.setValueAtTime(0.35, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
    osc.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.16);
  };

  // Ba-dum-tss
  triggerTom(t0, 210, 120);
  triggerSnare(t0 + 0.0, 0.14);
  triggerTom(t0 + 0.18, 160, 88);
  triggerSnare(t0 + 0.18, 0.22);

  const crash = ctx.createBufferSource();
  crash.buffer = createNoiseBuffer(ctx, 0.72);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(5200, t0 + 0.36);
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.28, t0 + 0.36);
  cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.06);
  crash.connect(hp);
  hp.connect(cg);
  cg.connect(master);
  crash.start(t0 + 0.36);
  crash.stop(t0 + 1.08);
  return 1.1;
}

function scheduleCountdownBeep(ctx: AudioContext, master: GainNode, t0: number): number {
  const pips = [
    { delay: 0, freq: 660, dur: 0.14, peak: 0.22 },
    { delay: 0.5, freq: 660, dur: 0.14, peak: 0.22 },
    { delay: 1.0, freq: 660, dur: 0.14, peak: 0.22 },
    { delay: 1.5, freq: 990, dur: 0.42, peak: 0.3 },
  ];
  pips.forEach(p => {
    const start = t0 + p.delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(p.freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(p.peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + p.dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + p.dur + 0.02);
  });
  return 2.0;
}

export function stopActiveAudioCue(): void {
  if (currentHandle) {
    const handle = currentHandle;
    currentHandle = null;
    handle.stop();
  }
}

export function playAudioCue(cueId: string, volume0to100 = 80): ActiveCueHandle | null {
  const preset = getAudioCuePreset(cueId);
  if (!preset) return null;

  stopActiveAudioCue();

  const ctx = getAudioContext();
  if (!ctx) return null;

  const master = ctx.createGain();
  const normalizedVol = Math.min(1, Math.max(0, volume0to100 / 100));
  const t0 = ctx.currentTime + 0.01;
  master.gain.setValueAtTime(Math.max(0.0001, normalizedVol * 0.8), t0);
  master.connect(ctx.destination);

  let durationSec = preset.durationSec;
  switch (cueId) {
    case 'intro-hit':
      durationSec = scheduleIntroHit(ctx, master, t0);
      break;
    case 'airhorn':
      durationSec = scheduleAirhorn(ctx, master, t0);
      break;
    case 'news-chime':
      durationSec = scheduleNewsChime(ctx, master, t0);
      break;
    case 'bass-drop':
      durationSec = scheduleBassDrop(ctx, master, t0);
      break;
    case 'transition-whoosh':
      durationSec = scheduleTransitionWhoosh(ctx, master, t0);
      break;
    case 'applause':
      durationSec = scheduleApplause(ctx, master, t0);
      break;
    case 'rimshot':
      durationSec = scheduleRimshot(ctx, master, t0);
      break;
    case 'countdown-beep':
      durationSec = scheduleCountdownBeep(ctx, master, t0);
      break;
    default:
      return null;
  }

  let stopped = false;
  let timerId: number | null = null;
  let resolveDone: (() => void) | null = null;

  const finish = () => {
    if (stopped) return;
    stopped = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.0001, now, 0.02);
      window.setTimeout(() => {
        try {
          master.disconnect();
        } catch {
          // Already disconnected
        }
      }, 120);
    } catch {
      // Ignore audio teardown edge cases
    }
    if (currentHandle?.cueId === cueId) {
      currentHandle = null;
    }
    resolveDone?.();
  };

  const done = new Promise<void>(resolve => {
    resolveDone = resolve;
    timerId = window.setTimeout(finish, Math.ceil(durationSec * 1000) + 60);
  });

  const handle: ActiveCueHandle = {
    cueId,
    stop: finish,
    done,
  };
  currentHandle = handle;
  return handle;
}
