export interface PodcastChapter {
  timeSec: number;
  label: string;
}

export interface PodcastComment {
  id: string;
  episodeId: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  text: string;
  createdAt: string;
}

export interface PodcastPlaylist {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  episodeIds: string[];
  createdAt: string;
}

export interface PodcastEpisode {
  id: string;
  episodeNumber: number;
  showName: string;
  title: string;
  host: string;
  guest: string;
  topic: '#Podcasts' | '#TechTalks' | '#LiveMusic' | '#Gaming';
  publishedAt: string;
  durationSeconds: number;
  plays: number;
  likes: number;
  likedBy: string[];
  comments: PodcastComment[];
  coverUrl: string;
  summary: string;
  chapters: PodcastChapter[];
  transcriptExcerpt: string;
  audioUrl?: string;
  sourceFeedUrl?: string;
}

export type AppViewMode = 'viewer' | 'broadcaster' | 'admin';
export type ViewerSubTab = 'stage' | 'multiview' | 'podcasts';

export interface ProfileLinks {
  website?: string;
  twitter?: string;
  youtube?: string;
}

export interface LoginEventRecord {
  id: string;
  uid: string;
  provider: string;
  rememberMe: boolean;
  userAgent: string;
  loggedInAt: string;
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
  isAdmin?: boolean;
  provider?: string;
  rememberMe?: boolean;
  loginCount?: number;
  lastLoginAt?: string;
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

export interface LinkedGoogleChatSpace {
  name: string;
  displayName: string;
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
  googleChatSpace?: LinkedGoogleChatSpace | null;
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

export type StreamSourceMode = 'camera' | 'screen' | 'canvas';

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

export interface StreamDiagnostics {
  viewerPeerState: RTCPeerConnectionState | 'idle';
  viewerIceState: RTCIceConnectionState | 'idle';
  broadcasterPeerCount: number;
  remoteVideoTracks: number;
  remoteAudioTracks: number;
  localVideoTracks: number;
  localAudioTracks: number;
  sourceKind: string;
  resolution: string | null;
  fps: number | null;
  bitrateKbps: number | null;
  lastError: string | null;
}
