import React, { useEffect, useState } from 'react';
import { Clock, Lock, ShieldCheck, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

const AVATAR_SWATCHES = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444'];
const TOPIC_CHOICES = ['#LiveMusic', '#TechTalks', '#Podcasts', '#Gaming'];

export const AuthProfileModal: React.FC = () => {
  const {
    authModalOpen,
    authModalTab,
    authReason,
    authUser,
    loginHistory,
    closeAuthModal,
    loginWithGoogle,
    updateProfile,
  } = useStudio();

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
    if (authUser) {
      setDisplayName(authUser.displayName || '');
      setTagline(authUser.tagline || '');
      setBio(authUser.bio || '');
      setFavoriteTopic(authUser.favoriteTopic || '#LiveMusic');
      setAvatarColor(authUser.avatarColor || '#6366f1');
      setWebsite(authUser.links?.website || '');
      setTwitter(authUser.links?.twitter || '');
      setYoutube(authUser.links?.youtube || '');
      if (typeof authUser.rememberMe === 'boolean') {
        setRememberMe(authUser.rememberMe);
      }
    }
  }, [authUser, authModalTab, authModalOpen]);

  if (!authModalOpen) return null;

  const isSignedIn = Boolean(authUser);

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    await loginWithGoogle(rememberMe);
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
              {isSignedIn ? 'Creator Account & Profile' : 'Sign In to Superstar Hub'}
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

          {!isSignedIn ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0F17] p-4 space-y-3">
                <p className="text-xs leading-relaxed text-slate-300">
                  Sign in with Google to save your creator profile, broadcast settings, and login session securely in cloud database management.
                </p>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  Keep my login session saved across reloads
                </label>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  {submitting ? 'Connecting account...' : 'Continue with Google'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium truncate">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    {authUser?.email}
                  </span>
                  <span className="text-[11px] text-emerald-300 shrink-0 tabular-nums">
                    {authUser?.loginCount || 1} saved login{(authUser?.loginCount || 1) === 1 ? '' : 's'}
                  </span>
                </div>
                {authUser?.lastLoginAt && (
                  <div className="text-[11px] text-emerald-300/80 flex items-center gap-1">
                    <Clock className="h-3 w-3 shrink-0" />
                    Last login: {new Date(authUser.lastLoginAt).toLocaleString()}
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3" autoComplete="on">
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
                  {submitting ? 'Saving Profile...' : 'Save Profile Changes'}
                </button>
              </form>

              {loginHistory.length > 0 && (
                <div className="rounded-lg border border-white/[0.08] bg-[#0B0F17] p-3 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent Saved Login Sessions
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {loginHistory.slice(0, 5).map(evt => (
                      <div
                        key={evt.id}
                        className="flex items-center justify-between text-[11px] text-slate-300 border-b border-white/[0.04] pb-1 last:border-b-0 last:pb-0"
                      >
                        <span className="truncate">{evt.provider === 'google.com' ? 'Google Sign-In' : evt.provider}</span>
                        <span className="text-slate-500 tabular-nums shrink-0">
                          {new Date(evt.loggedInAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
