import React, { useState } from 'react';
import { Mic2, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { PodcastEpisode } from '../types/studio';

const TOPICS: PodcastEpisode['topic'][] = ['#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'];

export const AddPodcastModal: React.FC = () => {
  const { addPodcastModalOpen, setAddPodcastModalOpen, publishPodcastEpisode, authUser } = useStudio();

  const [title, setTitle] = useState('');
  const [showName, setShowName] = useState('Creator Ledger');
  const [guest, setGuest] = useState('');
  const [topic, setTopic] = useState<PodcastEpisode['topic']>('#Podcasts');
  const [durationMinutes, setDurationMinutes] = useState(28);
  const [summary, setSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!addPodcastModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await publishPodcastEpisode({
      title,
      showName,
      guest: guest || 'Solo Host',
      topic,
      durationMinutes,
      summary,
    });
    setSubmitting(false);
    if (ok) {
      setTitle('');
      setGuest('');
      setSummary('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111827] shadow-2xl overflow-hidden">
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
                onChange={e => setDurationMinutes(Number(e.target.value) || 25)}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none tabular-nums"
              />
            </div>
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
            disabled={submitting}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? 'Publishing...' : 'Publish to Podcast Catalog'}
          </button>
        </form>
      </div>
    </div>
  );
};
