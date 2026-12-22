import type {
  BroadcastChannelState,
  BroadcastSession,
  ChannelGuest,
  ChatMessage,
  CuedAudioBroadcast,
  InviteRecord,
  InviteSummary,
  PodcastComment,
  PodcastEpisode,
  PodcastPlaylist,
  Poll,
  ProfileLinks,
  PublicUserProfile,
  QAModerationAction,
  QAQuestion,
  TelemetrySample,
} from '../src/types/studio';

export type {
  BroadcastChannelState,
  BroadcastSession,
  ChannelGuest,
  ChatMessage,
  CuedAudioBroadcast,
  InviteRecord,
  InviteSummary,
  PodcastComment,
  PodcastEpisode,
  PodcastPlaylist,
  Poll,
  ProfileLinks,
  PublicUserProfile,
  QAModerationAction,
  QAQuestion,
  TelemetrySample,
};

export interface QAQuestionRecord extends QAQuestion {
  upvoterKeys: Set<string>;
}

export interface BroadcastChannelRecord {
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
  viewerIds: Set<string>;
  peakViewers: number;
  guests: Map<string, ChannelGuest>;
  reactionCount: number;
  chatHistory: ChatMessage[];
  pinnedMessage: ChatMessage | null;
  activePoll: Poll | null;
  pollVoters: Map<string, number>;
  qaQuestions: QAQuestionRecord[];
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
