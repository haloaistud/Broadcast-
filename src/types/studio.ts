export type {
  PodcastChapter,
  PodcastComment,
  PodcastEpisode,
  PodcastPlaylist,
} from '../data/podcastDataset';

export type AppViewMode = 'viewer' | 'broadcaster' | 'admin';
export type ViewerSubTab = 'stage' | 'multiview' | 'podcasts';

export interface ProfileLinks {
  website?: string;
  twitter?: string;
  youtube?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  avatarColor: string;
  links: ProfileLinks;
  profileCompleted: boolean;
  createdAt: string;
}

export interface PublicUserProfile {
  id: string;
  displayName: string;
  role: string;
  isRegistered: boolean;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  avatarColor: string;
  links: ProfileLinks;
  createdAt: string;
  activeChannelId?: string;
  activeChannelName?: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderId: string;
  senderProfileId: string;
  senderAvatarColor: string;
  username: string;
  text: string;
  type: 'broadcaster' | 'viewer' | 'system';
  timestamp: string;
  replyTo?: { username: string; text: string } | null;
}

export interface PollOption {
  text: string;
  votes: number;
}

export interface Poll {
  question: string;
  options: PollOption[];
  totalVotes: number;
}

export interface ChannelGuest {
  socketId: string;
  profileId: string;
  avatarColor: string;
  username: string;
  mode: 'video' | 'audio';
  muted: boolean;
  joinedAt: number;
}

export interface BroadcastChannelState {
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
  viewerCount: number;
  guests: ChannelGuest[];
  reactionCount: number;
  pinnedMessage: ChatMessage | null;
  activePoll: Poll | null;
}

export interface RoomParticipant {
  id: string;
  profileId: string;
  username: string;
  isHost: boolean;
  role: string;
  avatarColor: string;
  tagline: string;
  isRegistered: boolean;
}

export interface ConnectedUserSnapshot {
  id: string;
  profileId: string;
  username: string;
  role: string;
  avatarColor: string;
  tagline: string;
  isRegistered: boolean;
  activeChannelId: string;
  activeChannelName: string;
  broadcasterChannelId: string | null;
  connectedAt: string;
}

export interface TelemetrySample {
  timestamp: string;
  viewers: number;
  activeStreams: number;
  chatVelocity: number;
}

export interface PlatformStats {
  realTimeViewers: number;
  totalConnections: number;
  activeStreams: number;
  totalChannels: number;
  chatVelocity: number;
  platformHealth: string;
  uptimeSeconds: number;
  viewershipHistory: TelemetrySample[];
  connectedUsers: ConnectedUserSnapshot[];
  channels: BroadcastChannelState[];
}

export interface BroadcastSession {
  id: string;
  title: string;
  date: string;
  duration: string;
  peak_viewers: number;
  channels: string[];
  ended_at: string;
}

export interface PodcastSummary {
  totalEpisodes: number;
  uniqueShows: number;
  totalPlays: number;
  totalLikes: number;
  totalHours: number;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
}
