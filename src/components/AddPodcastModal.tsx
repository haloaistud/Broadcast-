import React, { useRef, useState } from 'react';
import { Mic, Mic2, Square, Upload, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { PodcastEpisode } from '../types/studio';

const TOPICS: PodcastEpisode['topic'][] = ['#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'];

export const AddPodcastModal: React.FC = () => {
  const {
    addPodcastModalOpen,
    setAddPodcastModalOpen,
    publishPodcastEpisode,
    uploadStudioMedia,
    authUser,
    notify,
  } = useStudio();

  const [title, setTitle] = useState('');
  const [showName, setShowName] = useState('Creator Ledger');
  const [guest, setGuest] = useState('');
  const [topic, setTopic] = useState<PodcastEpisode['topic']>('#Podcasts');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [durationSecondsExact, setDurationSecondsExact] = useState<number | null>(null);
  const [summary, setSummary] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [recordingClip, setRecordingClip] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);

  if (!addPodcastModalOpen) return null;

  const detectDurationSeconds = (blobUrl: string): Promise<number | null> =>
    new Promise(resolve => {
      const audio = new Audio(blobUrl);
      const timer = window.setTimeout(() => resolve(null), 2000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          resolve(Math.round(audio.duration));
        } else {
          resolve(null);
        }
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
    });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAudio(true);
    const localPreviewUrl = URL.createObjectURL(file);
    const detected = await detectDurationSeconds(localPreviewUrl);
    URL.revokeObjectURL(localPreviewUrl);
    if (detected) {
      setDurationSecondsExact(detected);
      setDurationMinutes(Math.max(1, Math.round(detected / 60)));
    }
    const uploadedUrl = await uploadStudioMedia(file, file.type || 'audio/mpeg');
    setUploadingAudio(false);
    if (uploadedUrl) {
      setAudioUrl(uploadedUrl);
      notify('Audio file uploaded and ready for streaming.', 'success');
    }
  };

  const toggleVoiceRecording = async () => {
    if (!recordingClip) {
      if (typeof MediaRecorder === 'undefined') {
        notify('Voice recording is not supported in this browser.', 'error');
        return;
      }
      let micStream: MediaStream | null = null;
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunksRef.current = [];
        recordStartRef.current = Date.now();
        const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
        const supportedMime =
          typeof MediaRecorder.isTypeSupported === 'function'
            ? candidates.find(m => MediaRecorder.isTypeSupported(m))
            : undefined;
        const recorder = supportedMime
          ? new MediaRecorder(micStream, { mimeType: supportedMime })
          : new MediaRecorder(micStream);
        const activeMicStream = micStream;
        recorder.ondataavailable = ev => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          activeMicStream.getTracks().forEach(t => t.stop());
          const resolvedMime = recorder.mimeType || supportedMime || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: resolvedMime });
          const elapsed = Math.max(3, Math.round((Date.now() - recordStartRef.current) / 1000));
          setDurationSecondsExact(elapsed);
          setDurationMinutes(Math.max(1, Math.round(elapsed / 60)));
          setUploadingAudio(true);
          const url = await uploadStudioMedia(blob, blob.type);
          setUploadingAudio(false);
          if (url) {
            setAudioUrl(url);
            notify('Voice clip recorded and uploaded.', 'success');
          }
        };
        recorderRef.current = recorder;
        recorder.start(500);
        setRecordingClip(true);
      } catch {
        if (micStream) {
          micStream.getTracks().forEach(t => t.stop());
        }
        notify('Microphone permission unavailable for voice recording.', 'error');
      }
      return;
    }

    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecordingClip(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await publishPodcastEpisode({
      title,
      showName,
      guest: guest || 'Solo Host',
      topic,
      durationMinutes,
      durationSeconds: durationSecondsExact ?? undefined,
      summary,
      audioUrl: audioUrl.trim() || undefined,
    });
    setSubmitting(false);
    if (ok) {
      setTitle('');
      setGuest('');
      setSummary('');
      setAudioUrl('');
      setDurationSecondsExact(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111827] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2">
            <Mic2 className="h-4 w-4 text-indigo-400" />
            <h2 className="font-heading text-base font-bold text-white">Publish Podcast Episode</h2>
          </div>
          <button
            type="button"
            onClick={() => setAddPodcastModalOpen(false)}
            aria-label="Close publish episode modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Episode Title</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Inside Low-Latency Audio Routing"
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Show Name</label>
              <input
                type="text"
                maxLength={60}
                value={showName}
                onChange={e => setShowName(e.target.value)}
                placeholder="Creator Ledger"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Guest</label>
              <input
                type="text"
                maxLength={60}
                value={guest}
                onChange={e => setGuest(e.target.value)}
                placeholder={authUser?.displayName ? 'Solo or Guest Name' : 'Guest Name'}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Topic</label>
              <select
                value={topic}
                onChange={e => setTopic(e.target.value as PodcastEpisode['topic'])}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                {TOPICS.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Duration (minutes)</label>
              <input
                type="number"
                min={1}
                max={240}
                value={durationMinutes}
                onChange={e => {
                  setDurationSecondsExact(null);
                  setDurationMinutes(Number(e.target.value) || 15);
                }}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none tabular-nums"
              />
            </div>
          </div>

          {/* Real Audio Attachment: Upload / Voice Record / External URL */}
          <div className="rounded-lg border border-white/[0.08] bg-[#0B0F17] p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-300">
              <span>Audio Source (Optional)</span>
              {uploadingAudio && <span className="text-[11px] text-indigo-300">Uploading...</span>}
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50">
                <Upload className="h-3.5 w-3.5 text-indigo-400" />
                Upload Audio File
                <input
                  type="file"
                  accept="audio/*,video/webm"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={toggleVoiceRecording}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  recordingClip
                    ? 'border-red-500/50 bg-red-500/15 text-red-300'
                    : 'border-white/10 bg-[#111827] text-slate-200 hover:border-amber-400/50'
                }`}
              >
                {recordingClip ? <Square className="h-3 w-3" /> : <Mic className="h-3.5 w-3.5 text-amber-400" />}
                {recordingClip ? 'Stop Recording' : 'Record Voice Clip'}
              </button>
            </div>

            <input
              type="text"
              value={audioUrl}
              onChange={e => setAudioUrl(e.target.value)}
              placeholder="Or paste HTTPS MP3/M4A URL..."
              className="w-full rounded-lg border border-white/10 bg-[#111827] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Show Notes Summary</label>
            <textarea
              rows={3}
              maxLength={260}
              value={summary}
              onChange={e => setSummary(e.target.value)}
              placeholder="Key takeaways, studio setup, and listener highlights..."
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingAudio || recordingClip}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? 'Publishing...' : 'Publish to Podcast Catalog'}
          </button>
        </form>
      </div>
    </div>
  );
};
