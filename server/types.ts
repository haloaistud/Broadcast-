import type {
  BroadcastChannelState,
  BroadcastSession,
  ChannelGuest,
  ChatMessage,
  LinkedGoogleChatSpace,
  PodcastComment,
  PodcastEpisode,
  PodcastPlaylist,
  Poll,
  ProfileLinks,
  PublicUserProfile,
  TelemetrySample,
} from '../src/types/studio';

export type {
  BroadcastChannelState,
  BroadcastSession,
  ChannelGuest,
  ChatMessage,
  LinkedGoogleChatSpace,
  PodcastComment,
  PodcastEpisode,
  PodcastPlaylist,
  Poll,
  ProfileLinks,
  PublicUserProfile,
  TelemetrySample,
};

export interface BroadcastChannelRecord {
  id: string;
  name: string;
  topic: string;
  hostName: string;
  hostProfileId: string | null;
  slotType: 'main' | 'custom';
  broadcasterId: string | null;
  isLive: boolean;
  startTime: number | null;
  scene: string;
  lowerThird: { enabled: boolean; text: string };
  audioChannels: { hostMic: number; micMuted: boolean };
  themeColor: string;
  viewerIds: Set<string>;
  peakViewers: number;
  guests: Map<string, ChannelGuest>;
  reactionCount: number;
  chatHistory: ChatMessage[];
  pinnedMessage: ChatMessage | null;
  activePoll: Poll | null;
  googleChatSpace: LinkedGoogleChatSpace | null;
}

export interface UserAccount {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  displayName: string;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  avatarColor: string;
  links: ProfileLinks;
  profileCompleted: boolean;
  isAdmin?: boolean;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  userId: string;
  expiresAt: number;
}
