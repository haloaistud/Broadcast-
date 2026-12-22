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
  isBot?: boolean;
  botRole?: BotRole;
}

export type BotRole = 'npc_admin' | 'npc_user' | 'npc_mod' | 'npc_ux';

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
  isBot?: boolean;
  botRole?: BotRole;
}

export interface PollOption {
  text: string;
  votes: number;
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  totalVotes: number;
  createdAt: string;
  createdBy: string;
}

export interface QAQuestion {
  id: string;
  channelId: string;
  authorId: string;
  authorProfileId: string;
  authorName: string;
  authorAvatarColor: string;
  anonymous: boolean;
  text: string;
  upvotes: number;
  status: 'open' | 'answered';
  pinned: boolean;
  createdAt: string;
  answeredAt?: string | null;
  answeredBy?: string | null;
}

export type QAModerationAction = 'answer' | 'reopen' | 'pin' | 'unpin' | 'delete';

export interface ChannelGuest {
  socketId: string;
  profileId: string;
  avatarColor: string;
  username: string;
  mode: 'video' | 'audio';
  muted: boolean;
  joinedAt: number;
}

export interface PodcastChannelEpisode {
  id: string;
  title: string;
  audioUrl: string;
  publishedAt: string;
  durationSeconds: number;
  summary: string;
  coverUrl: string;
}

export interface PodcastChannelItem {
  id: string;
  title: string;
  author: string;
  description: string;
  feedUrl: string;
  websiteUrl?: string;
  artworkUrl: string;
  topic: '#Podcasts' | '#TechTalks' | '#LiveMusic' | '#Gaming';
  isDefault: boolean;
  lastFetchedAt: string | null;
  error: string | null;
  episodes: PodcastChannelEpisode[];
}

export interface PodcastSearchResult {
  collectionId: number;
  title: string;
  author: string;
  feedUrl: string;
  artworkUrl: string;
  genre: string;
  trackCount: number;
}

export interface CuedAudioBroadcast {
  id: string;
  title: string;
  showName: string;
  host: string;
  audioUrl: string;
  coverUrl?: string;
  durationSeconds: number;
  topic: string;
  cuedBy: string;
  cuedAt: string;
}

export type AudioCueCategory = 'stinger' | 'sfx';

export interface AudioCueEvent {
  id: string;
  channelId: string;
  cueId: string;
  label: string;
  category: AudioCueCategory;
  durationSec: number;
  triggeredBy: string;
  triggeredAt: string;
}

export interface BroadcastChannelState {
  id: string;
  name: string;
  topic: string;
  hostName: string;
  hostProfileId: string | null;
  slotType: 'main' | 'podcast' | 'custom';
  broadcasterId: string | null;
  isLive: boolean;
  startTime: number | null;
  scene: string;
  lowerThird: { enabled: boolean; text: string };
  audioChannels: { hostMic: number; micMuted: boolean };
  cuedAudio: CuedAudioBroadcast | null;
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
  isBot?: boolean;
  botRole?: BotRole;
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
  isBot?: boolean;
  botRole?: BotRole;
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

export interface InviteRecord {
  code: string;
  channelId: string;
  inviterName: string;
  customTagline: string;
  clicks: number;
  joins: number;
  createdAt: string;
}

export interface InviteSummary {
  totalClicks: number;
  totalJoins: number;
  channelClicks: number;
  channelJoins: number;
}

export interface InviteArrival {
  code: string;
  channelId: string;
  inviterName: string | null;
  tagline: string | null;
}

export interface BotIdentity {
  id: string;
  role: BotRole;
  displayName: string;
  avatarColor: string;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  links: ProfileLinks;
  createdAt: string;
  isBot: true;
  allowedActions: string[];
}

export interface BotPersonaVersion {
  version: number;
  systemPrompt: string;
  tone: 'warm' | 'neutral' | 'concise' | 'playful';
  slangLevel: 'none' | 'light' | 'casual';
  updatedAt: string;
  updatedBy: string;
}

export interface BotPersonaConfig {
  role: BotRole;
  displayName: string;
  version: number;
  systemPrompt: string;
  tone: 'warm' | 'neutral' | 'concise' | 'playful';
  slangLevel: 'none' | 'light' | 'casual';
  allowedActions: string[];
  updatedAt: string;
  history: BotPersonaVersion[];
}

export interface RoomBotConfig {
  npc_admin: boolean;
  npc_user: boolean;
  npc_mod: boolean;
  npc_ux: boolean;
}

export interface BotErrorCorrectionReport {
  prunedMutes: number;
  prunedSlowModes: number;
  clearedOrphanRooms: number;
  circuitReset: boolean;
  recoveredAt: string;
  summary: string;
}

export interface BotBudgetState {
  dateUtc: string;
  dailyAiLimit: number;
  usedToday: number;
  deterministicCountToday: number;
  skippedBusyCount: number;
  alertThresholdPct: number;
}

export interface BotHealthState {
  queueDepth: number;
  consecutiveErrors: number;
  lastError: string | null;
  lastErrorAt: string | null;
  backoffUntil: string | null;
  mode: 'hybrid' | 'deterministic-fallback' | 'paused';
  geminiConfigured: boolean;
  lastAiCallAt: string | null;
  banterTurnsUsed: number;
}

export interface BotOrchestratorSettings {
  globalEnabled: boolean;
  dailyAiLimit: number;
  perRoomCooldownSec: number;
  busyChatMsgsPerMin: number;
  idleCheckInSec: number;
  slowModeDefaultSec: number;
  rooms: Record<string, RoomBotConfig>;
}

export interface ModerationMuteRecord {
  id: string;
  targetKey: string;
  targetSocketId: string | null;
  username: string;
  channelId: string;
  channelName: string;
  reason: string;
  expiresAt: string;
  createdAt: string;
  issuedBy: 'npc_mod' | 'admin';
}

export interface RoomSlowModeState {
  channelId: string;
  seconds: number;
  expiresAt: string;
  reason: string;
}

export interface ModerationEscalationTicket {
  id: string;
  channelId: string;
  channelName: string;
  targetKey: string;
  targetSocketId: string | null;
  username: string;
  messageText: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
  recommendedAction: 'warn' | 'temp_mute' | 'human_ban_review';
  source: 'deterministic' | 'gemini-4-hydrogen' | 'user_ping';
  status: 'open' | 'approved' | 'dismissed';
  createdAt: string;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolutionNote?: string | null;
}

export interface UXFrictionEvent {
  id: string;
  channelId: string;
  screen: string;
  intent: string;
  dropOffStep: string;
  resolution: string;
  triggerType: 'failed_tap' | 'abandoned_setup' | 'rage_click' | 'help_query' | 'stream_error';
  createdAt: string;
}

export interface UXTipCard {
  id: string;
  title: string;
  message: string;
  screen: string;
  actionLabel?: string;
  actionTarget?: 'help' | 'stage' | 'podcasts' | 'broadcaster' | 'multiview' | 'auth';
  createdAt: string;
  source: 'deterministic' | 'gemini-4-hydrogen';
}

export interface UXFrictionSummary {
  headline: string;
  topFrictionPoints: string[];
  recommendedFixes: string[];
  eventCount: number;
  generatedAt: string;
  source: 'deterministic' | 'gemini-4-hydrogen';
}

export interface UserModerationState {
  channelId: string;
  mutedUntil: number | null;
  muteReason: string | null;
  slowModeSec: number;
  slowModeUntil: number | null;
  lastSentAt: number | null;
}

export interface BotDashboardSnapshot {
  identities: BotIdentity[];
  settings: BotOrchestratorSettings;
  budget: BotBudgetState;
  health: BotHealthState;
  personas: BotPersonaConfig[];
  mutes: ModerationMuteRecord[];
  slowModes: RoomSlowModeState[];
  escalations: ModerationEscalationTicket[];
  uxEvents: UXFrictionEvent[];
  latestUxSummary: UXFrictionSummary | null;
  lastErrorCorrection: BotErrorCorrectionReport | null;
  channels: { id: string; name: string; isLive: boolean; humanViewerCount: number }[];
}
