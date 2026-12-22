import React from 'react';
import { Megaphone, UserPlus, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const InviteWelcomeBanner: React.FC = () => {
  const {
    inviteArrival,
    dismissInviteArrival,
    channels,
    authUser,
    openAuthModal,
    openInviteModal,
    joinChannel,
    setRole,
    setViewerSubTab,
  } = useStudio();

  if (!inviteArrival) return null;

  const targetChannel = channels.find(c => c.id === inviteArrival.channelId);
  const channelLabel = targetChannel?.name || 'Main Channel';

  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-[#111827] px-4 py-3 text-xs">
      <div className="flex items-start gap-2.5 min-w-0">
        <Megaphone className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold text-white break-words">
            {inviteArrival.inviterName
              ? `${inviteArrival.inviterName} invited you to ${channelLabel}`
              : `You were invited to ${channelLabel}`}
          </p>
          {inviteArrival.tagline && (
            <p className="text-slate-400 break-words">{inviteArrival.tagline}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {targetChannel && (
          <button
            type="button"
            onClick={() => {
              joinChannel(targetChannel.id);
              setRole('viewer');
              setViewerSubTab('stage');
            }}
            className="rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.06] whitespace-nowrap"
          >
            Jump to Room
          </button>
        )}
        {!authUser ? (
          <button
            type="button"
            onClick={() => openAuthModal('login', `Sign in to chat and join ${channelLabel}.`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Join Free
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openInviteModal(inviteArrival.channelId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
          >
            Invite a Friend
          </button>
        )}
        <button
          type="button"
          onClick={dismissInviteArrival}
          aria-label="Dismiss invite banner"
          className="rounded-lg p-1 text-slate-400 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
