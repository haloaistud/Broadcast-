import React from 'react';
import { Bot, Calendar, ExternalLink, Globe, Radio, ShieldCheck, User, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { formatJoinDate, getInitials, isSafeHttpUrl } from '../utils/format';

export const PublicProfileModal: React.FC = () => {
  const {
    profileModalOpen,
    profileModalLoading,
    inspectedProfile,
    closeUserProfile,
    authUser,
    openAuthModal,
  } = useStudio();

  if (!profileModalOpen || !inspectedProfile) return null;

  const isOwnProfile = Boolean(authUser && authUser.id === inspectedProfile.id);
  const links = inspectedProfile.links || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111827] shadow-2xl overflow-hidden">
        {/* Top Banner */}
        <div
          className="h-20 w-full relative"
          style={{
            background: `linear-gradient(135deg, ${inspectedProfile.avatarColor || '#6366f1'}44, #0B0F17)`,
          }}
        >
          <button
            type="button"
            onClick={closeUserProfile}
            aria-label="Close profile card"
            className="absolute right-3 top-3 rounded-lg bg-black/40 p-1.5 text-slate-300 hover:bg-black/70 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pb-6">
          {/* Avatar + Identity */}
          <div className="-mt-9 flex items-end justify-between gap-3">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-xl border-4 border-[#111827] text-lg font-bold text-white shadow-lg"
              style={{ backgroundColor: inspectedProfile.avatarColor || '#6366f1' }}
            >
              {getInitials(inspectedProfile.displayName)}
            </div>

            {isOwnProfile && (
              <button
                type="button"
                onClick={() => {
                  closeUserProfile();
                  openAuthModal('profile');
                }}
                className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1]"
              >
                Edit Profile
              </button>
            )}
          </div>

          <div className="mt-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-heading text-lg font-bold text-white">
                {inspectedProfile.displayName}
              </h3>
              <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-300">
                {inspectedProfile.role}
              </span>
              {inspectedProfile.isBot ? (
                <span className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0F17] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                  <Bot className="h-3 w-3 text-indigo-300" />
                  Bot
                </span>
              ) : inspectedProfile.isRegistered ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verified Profile
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <User className="h-3 w-3" />
                  Guest Listener
                </span>
              )}
            </div>

            <p className="mt-1 text-xs font-medium text-amber-300/90">
              {inspectedProfile.tagline}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {inspectedProfile.bio}
            </p>
          </div>

          {/* Metadata grid */}
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-white/[0.07] bg-[#0B0F17]/70 p-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Favorite Topic</div>
              <div className="mt-0.5 font-medium text-slate-200">{inspectedProfile.favoriteTopic}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Joined
              </div>
              <div className="mt-0.5 font-medium text-slate-200 tabular-nums">
                {formatJoinDate(inspectedProfile.createdAt)}
              </div>
            </div>
            {inspectedProfile.activeChannelName && (
              <div className="col-span-2 pt-2 border-t border-white/[0.06] flex items-center justify-between">
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Radio className="h-3 w-3 text-indigo-400" />
                  Current Room
                </span>
                <span className="font-medium text-slate-200">{inspectedProfile.activeChannelName}</span>
              </div>
            )}
          </div>

          {/* Social / External Links */}
          {(isSafeHttpUrl(links.website) || isSafeHttpUrl(links.twitter) || isSafeHttpUrl(links.youtube)) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {isSafeHttpUrl(links.website) && (
                <a
                  href={links.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.09]"
                >
                  <Globe className="h-3.5 w-3.5 text-indigo-400" />
                  Website
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </a>
              )}
              {isSafeHttpUrl(links.twitter) && (
                <a
                  href={links.twitter}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.09]"
                >
                  X / Social
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </a>
              )}
              {isSafeHttpUrl(links.youtube) && (
                <a
                  href={links.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.09]"
                >
                  YouTube
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </a>
              )}
            </div>
          )}

          {profileModalLoading && (
            <p className="mt-3 text-[11px] text-slate-500">Syncing latest profile details...</p>
          )}
        </div>
      </div>
    </div>
  );
};
