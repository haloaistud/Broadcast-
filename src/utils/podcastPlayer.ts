export interface PodcastPlayerCallbacks {
  onTimeUpdate: (seconds: number) => void;
  onDurationLoaded: (seconds: number) => void;
  onEnded: () => void;
  onPlaybackError: (message: string) => void;
}

export class RealPodcastAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private callbacks: PodcastPlayerCallbacks;

  constructor(callbacks: PodcastPlayerCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureElement(): HTMLAudioElement {
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'metadata';
      el.crossOrigin = 'anonymous';
      el.addEventListener('timeupdate', () => {
        this.callbacks.onTimeUpdate(Math.floor(el.currentTime || 0));
      });
      el.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(el.duration) && el.duration > 0) {
          this.callbacks.onDurationLoaded(Math.round(el.duration));
        }
      });
      el.addEventListener('ended', () => {
        this.callbacks.onEnded();
      });
      el.addEventListener('error', () => {
        this.callbacks.onPlaybackError('Audio stream could not be loaded by browser.');
      });
      this.audio = el;
    }
    return this.audio;
  }

  async play(audioUrl: string, volumePct: number, startSec = 0): Promise<boolean> {
    const el = this.ensureElement();
    el.volume = Math.max(0, Math.min(1, volumePct / 100));
    try {
      if (this.currentUrl !== audioUrl) {
        el.src = audioUrl;
        this.currentUrl = audioUrl;
        el.load();
      }
      if (startSec > 0 && Number.isFinite(startSec)) {
        el.currentTime = startSec;
      }
      await el.play();
      return true;
    } catch {
      this.callbacks.onPlaybackError('Playback blocked or unsupported audio format.');
      return false;
    }
  }

  pause(): void {
    this.audio?.pause();
  }

  seek(sec: number): void {
    if (!this.audio || !this.currentUrl) return;
    try {
      this.audio.currentTime = Math.max(0, sec);
    } catch {
      // Ignore seek before metadata load
    }
  }

  setVolume(volumePct: number): void {
    if (!this.audio) return;
    this.audio.volume = Math.max(0, Math.min(1, volumePct / 100));
  }

  stop(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.currentUrl = null;
  }
}
