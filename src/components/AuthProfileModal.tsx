import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

const AVATAR_SWATCHES = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444'];
const TOPIC_CHOICES = ['#LiveMusic', '#TechTalks', '#Podcasts', '#Gaming'];

export const AuthProfileModal: React.FC = () => {
  const {
    authModalOpen,
    authModalTab,
    authReason,
    authUser,
    closeAuthModal,
    openAuthModal,
    loginAccount,
    registerAccount,
    updateProfile,
  } = useStudio();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [tagline, setTagline] = useState('');
  const [bio, setBio] = useState('');
  const [favoriteTopic, setFavoriteTopic] = useState('#LiveMusic');
  const [avatarColor, setAvatarColor] = useState('#6366f1');
  const [website, setWebsite] = useState('');
  const [twitter, setTwitter] = useState('');
  const [youtube, setYoutube] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authUser && authModalTab === 'profile') {
      setDisplayName(authUser.displayName || '');
      setTagline(authUser.tagline || '');
      setBio(authUser.bio || '');
      setFavoriteTopic(authUser.favoriteTopic || '#LiveMusic');
      setAvatarColor(authUser.avatarColor || '#6366f1');
      setWebsite(authUser.links?.website || '');
      setTwitter(authUser.links?.twitter || '');
      setYoutube(authUser.links?.youtube || '');
    }
  }, [authUser, authModalTab, authModalOpen]);

  if (!authModalOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await loginAccount(email, password, rememberMe);
    setSubmitting(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await registerAccount({
      email,
      password,
      displayName,
      tagline,
      bio,
      favoriteTopic,
      avatarColor,
      links: { website, twitter, youtube },
      rememberMe,
    });
    setSubmitting(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await updateProfile({
      displayName,
      tagline,
      bio,
      favoriteTopic,
      avatarColor,
      links: { website, twitter, youtube },
    });
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-[#111827] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-indigo-400" />
            <h2 className="font-heading text-base font-bold text-white">
              {authModalTab === 'profile' ? 'Creator Profile Settings' : 'Creator Account & Profile'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {authReason && (
            <div className="rounded-lg border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-200">
              {authReason}
            </div>
          )}

          {authModalTab === 'profile' && authUser && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span className="truncate">Saved account: {authUser.email}</span>
              <span className="text-[11px] text-emerald-300 shrink-0">Session active</span>
            </div>
          )}

          {authModalTab !== 'profile' && (
            <div className="flex gap-1 rounded-lg bg-[#0B0F17] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => openAuthModal('login', authReason)}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                  authModalTab === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register', authReason)}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                  authModalTab === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account & Profile
              </button>
            </div>
          )}

          {authModalTab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3" autoComplete="on">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="creator@example.com"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={e => setRememberMe(e.target.checked)}
                  className="accent-indigo-500"
                />
                Keep me signed in on this browser (7-day saved session)
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Log In'}
              </button>
            </form>
          )}

          {(authModalTab === 'register' || authModalTab === 'profile') && (
            <form
              onSubmit={authModalTab === 'register' ? handleRegister : handleSaveProfile}
              className="space-y-3"
              autoComplete="on"
            >
              {authModalTab === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                      <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="creator@example.com"
                        className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                      <input
                        type="password"
                        name="password"
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={e => setRememberMe(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    Keep login session & profile saved across reloads
                  </label>
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Display Name</label>
                  <input
                    type="text"
                    name="displayName"
                    autoComplete="nickname"
                    required
                    minLength={2}
                    maxLength={40}
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    placeholder="DJ Nova / Studio Host"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Favorite Topic</label>
                  <select
                    value={favoriteTopic}
                    onChange={e => setFavoriteTopic(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  >
                    {TOPIC_CHOICES.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Public Tagline</label>
                <input
                  type="text"
                  maxLength={90}
                  value={tagline}
                  onChange={e => setTagline(e.target.value)}
                  placeholder="Audio Engineer & Late-Night Podcast Host"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Bio</label>
                <textarea
                  rows={2}
                  maxLength={160}
                  value={bio}
                  onChange={e => setBio(e.target.value)}
                  placeholder="Tell viewers and co-hosts what your shows cover..."
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Avatar Accent</label>
                <div className="flex items-center gap-2">
                  {AVATAR_SWATCHES.map(hex => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAvatarColor(hex)}
                      aria-label={`Select color ${hex}`}
                      className={`h-7 w-7 rounded-lg border-2 transition ${
                        avatarColor === hex ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Website URL</label>
                  <input
                    type="text"
                    value={website}
                    onChange={e => setWebsite(e.target.value)}
                    placeholder="https://site.com"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">X / Handle</label>
                  <input
                    type="text"
                    value={twitter}
                    onChange={e => setTwitter(e.target.value)}
                    placeholder="@handle"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">YouTube URL</label>
                  <input
                    type="text"
                    value={youtube}
                    onChange={e => setYoutube(e.target.value)}
                    placeholder="https://youtube.com/@..."
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {submitting
                  ? 'Saving...'
                  : authModalTab === 'register'
                  ? 'Create Profile & Unlock Channels'
                  : 'Save Profile Changes'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
