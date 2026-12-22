import React from 'react';
import { useStudio } from '../context/StudioContext';
import { getInitials } from '../utils/format';
import type { PublicUserProfile } from '../types/studio';

interface UserAvatarBadgeProps {
  profileId: string;
  name: string;
  avatarColor?: string;
  fallback?: Partial<PublicUserProfile>;
  subtitle?: string;
  size?: 'xs' | 'sm' | 'md';
  nameClassName?: string;
  className?: string;
  showAvatar?: boolean;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'h-4 w-4 text-[9px] rounded',
  sm: 'h-5 w-5 text-[9px] rounded',
  md: 'h-7 w-7 text-[10px] rounded-md',
};

export const UserAvatarBadge: React.FC<UserAvatarBadgeProps> = ({
  profileId,
  name,
  avatarColor = '#6366f1',
  fallback,
  subtitle,
  size = 'sm',
  nameClassName = 'text-xs font-semibold text-slate-200',
  className = '',
  showAvatar = true,
}) => {
  const { openUserProfile } = useStudio();

  const handleClick = () => {
    if (!profileId || profileId === 'system') return;
    openUserProfile(profileId, {
      displayName: name,
      avatarColor,
      isBot: profileId.startsWith('bot:') ? true : fallback?.isBot,
      ...fallback,
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-2 text-left hover:underline min-w-0 ${className}`}
    >
      {showAvatar && (
        <span
          className={`inline-flex shrink-0 items-center justify-center font-bold text-white ${SIZE_CLASSES[size]}`}
          style={{ backgroundColor: avatarColor || '#6366f1' }}
        >
          {getInitials(name)}
        </span>
      )}
      <span className="min-w-0">
        <span className={`block truncate ${nameClassName}`}>{name}</span>
        {subtitle && <span className="block truncate text-[10px] text-slate-500">{subtitle}</span>}
      </span>
    </button>
  );
};
