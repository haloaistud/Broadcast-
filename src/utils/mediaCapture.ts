import type { MediaDeviceOption, StreamSourceMode } from '../types/studio';

export interface AnimatedCanvasResult {
  stream: MediaStream;
  cleanup: () => void;
}

export function createAnimatedStudioCanvasStream(
  title: string,
  host: string
): AnimatedCanvasResult {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  let phase = 0;

  const drawFrame = () => {
    if (!ctx) return;
    phase += 0.12;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#0B0F17');
    grad.addColorStop(1, '#161E2E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(88, 84, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('LIVE STUDIO FEED', 112, 92);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText((title || 'Main Channel').slice(0, 34), 76, 330);

    ctx.fillStyle = '#A5B4FC';
    ctx.font = '28px sans-serif';
    ctx.fillText(`Host: ${host || 'Creator'}`, 76, 385);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '20px monospace';
    ctx.fillText(`UTC ${new Date().toISOString().slice(11, 19)}`, 76, 445);

    for (let i = 0; i < 24; i++) {
      const amp = 18 + Math.abs(Math.sin(phase + i * 0.45)) * 70;
      ctx.fillStyle = i % 3 === 0 ? '#F59E0B' : '#6366F1';
      ctx.fillRect(76 + i * 22, 600 - amp, 12, amp);
    }
  };

  drawFrame();
  const intervalId = window.setInterval(drawFrame, 100);
  const stream = canvas.captureStream(15);

  let oscCtx: AudioContext | null = null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      oscCtx = new AudioCtx();
      const dst = oscCtx.createMediaStreamDestination();
      const osc = oscCtx.createOscillator();
      const gain = oscCtx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(dst);
      osc.start();
      dst.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    }
  } catch {
    // Optional silent carrier track
  }

  return {
    stream,
    cleanup: () => {
      window.clearInterval(intervalId);
      if (oscCtx) {
        oscCtx.close().catch(() => {});
      }
    },
  };
}

export async function enumerateStudioDevices(): Promise<{
  videoDevices: MediaDeviceOption[];
  audioDevices: MediaDeviceOption[];
}> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return { videoDevices: [], audioDevices: [] };
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices
      .filter(d => d.kind === 'videoinput')
      .map((d, i) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${i + 1}`,
      }));
    const audioDevices = devices
      .filter(d => d.kind === 'audioinput')
      .map((d, i) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${i + 1}`,
      }));
    return { videoDevices, audioDevices };
  } catch {
    return { videoDevices: [], audioDevices: [] };
  }
}

export async function acquireStudioBroadcastStream(opts: {
  sourceMode: StreamSourceMode;
  videoDeviceId?: string;
  audioDeviceId?: string;
  labelName: string;
  labelHost: string;
  onFallbackNotice?: (msg: string) => void;
  onScreenTrackEnded?: () => void;
}): Promise<{ stream: MediaStream; kind: string; cleanupCanvas: (() => void) | null }> {
  const {
    sourceMode,
    videoDeviceId,
    audioDeviceId,
    labelName,
    labelHost,
    onFallbackNotice,
    onScreenTrackEnded,
  } = opts;

  if (sourceMode === 'canvas') {
    const res = createAnimatedStudioCanvasStream(labelName, labelHost);
    return { stream: res.stream, kind: 'studio-canvas', cleanupCanvas: res.cleanup };
  }

  if (sourceMode === 'screen') {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: true,
      });
      const screenVideoTrack = displayStream.getVideoTracks()[0];
      if (screenVideoTrack && onScreenTrackEnded) {
        screenVideoTrack.addEventListener(
          'ended',
          () => {
            onScreenTrackEnded();
          },
          { once: true }
        );
      }
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
        });
        micStream.getAudioTracks().forEach(t => displayStream.addTrack(t));
      } catch {
        // Screen-only stream without microphone is valid
      }
      return { stream: displayStream, kind: 'screen-share', cleanupCanvas: null };
    } catch {
      onFallbackNotice?.('Screen capture cancelled — switching to camera/canvas fallback.');
    }
  }

  const videoConstraint: boolean | MediaTrackConstraints = videoDeviceId
    ? {
        deviceId: { ideal: videoDeviceId },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      }
    : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };

  const audioConstraint: boolean | MediaTrackConstraints = audioDeviceId
    ? {
        deviceId: { ideal: audioDeviceId },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
    : { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraint,
      audio: audioConstraint,
    });
    return { stream, kind: 'camera+mic', cleanupCanvas: null };
  } catch {
    try {
      const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      const canvasRes = createAnimatedStudioCanvasStream(labelName, labelHost);
      const merged = new MediaStream([
        ...canvasRes.stream.getVideoTracks(),
        ...audioOnly.getAudioTracks(),
      ]);
      onFallbackNotice?.('Camera unavailable — broadcasting Studio Canvas video with live microphone.');
      return { stream: merged, kind: 'mic+canvas', cleanupCanvas: canvasRes.cleanup };
    } catch {
      const canvasRes = createAnimatedStudioCanvasStream(labelName, labelHost);
      onFallbackNotice?.('No camera/mic detected — broadcasting animated Studio Canvas feed.');
      return { stream: canvasRes.stream, kind: 'studio-canvas', cleanupCanvas: canvasRes.cleanup };
    }
  }
}

export async function tuneVideoSenderQuality(pc: RTCPeerConnection) {
  try {
    const videoSender = pc.getSenders().find(s => s.track?.kind === 'video');
    if (!videoSender) return;
    const params = videoSender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = 2_500_000;
    params.degradationPreference = 'maintain-framerate';
    await videoSender.setParameters(params);
  } catch {
    // Some browsers disallow parameter mutation on specific tracks
  }
}

export async function readPeerTelemetry(
  pc: RTCPeerConnection,
  prevTracker: { bytes: number; timestamp: number } | null
): Promise<{
  rttMs: number | null;
  resolution: string | null;
  fps: number | null;
  bitrateKbps: number | null;
  nextTracker: { bytes: number; timestamp: number } | null;
}> {
  const stats = await pc.getStats();
  let rttMs: number | null = null;
  let resolution: string | null = null;
  let fps: number | null = null;
  let bitrateKbps: number | null = null;
  let nextTracker = prevTracker;

  stats.forEach((report: any) => {
    if (
      report.type === 'candidate-pair' &&
      report.state === 'succeeded' &&
      typeof report.currentRoundTripTime === 'number'
    ) {
      rttMs = Math.round(report.currentRoundTripTime * 1000);
    }
    if (report.type === 'inbound-rtp' && report.kind === 'video') {
      if (report.frameWidth && report.frameHeight) {
        resolution = `${report.frameWidth}×${report.frameHeight}`;
      }
      if (typeof report.framesPerSecond === 'number') {
        fps = Math.round(report.framesPerSecond);
      }
      if (typeof report.bytesReceived === 'number' && typeof report.timestamp === 'number') {
        if (prevTracker && report.timestamp > prevTracker.timestamp && report.bytesReceived >= prevTracker.bytes) {
          const dtSec = (report.timestamp - prevTracker.timestamp) / 1000;
          const bits = (report.bytesReceived - prevTracker.bytes) * 8;
          bitrateKbps = Math.round(bits / dtSec / 1000);
        }
        nextTracker = { bytes: report.bytesReceived, timestamp: report.timestamp };
      }
    }
  });

  return { rttMs, resolution, fps, bitrateKbps, nextTracker };
}
