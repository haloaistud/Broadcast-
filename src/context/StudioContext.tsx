import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  GoogleAuthProvider,
  onIdTokenChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import type {
  AppViewMode,
  AudioCueEvent,
  AuthUser,
  BotDashboardSnapshot,
  BroadcastChannelState,
  BroadcastSession,
  ChatMessage,
  ConnectedUserSnapshot,
  InviteArrival,
  InviteRecord,
  LoginEventRecord,
  MediaDeviceOption,
  PlatformStats,
  PodcastChannelEpisode,
  PodcastChannelItem,
  PodcastEpisode,
  PodcastPlaylist,
  PodcastSummary,
  Poll,
  ProfileLinks,
  PublicUserProfile,
  QAModerationAction,
  QAQuestion,
  RoomParticipant,
  StreamDiagnostics,
  StreamSourceMode,
  ToastItem,
  UserModerationState,
  UXFrictionEvent,
  UXTipCard,
  ViewerSubTab,
} from '../types/studio';
import { auth, googleProvider } from '../firebase';
import {
  fetchPublicProfileFromFirestore,
  saveCreatorProfileToFirestore,
  syncFirebaseLoginAndProfile,
} from '../services/userProfileDb';
import {
  acquireStudioBroadcastStream,
  enumerateStudioDevices,
  readPeerTelemetry,
  tuneVideoSenderQuality,
} from '../utils/mediaCapture';
import { RealPodcastAudioPlayer } from '../utils/podcastPlayer';
import { getAudioCuePreset, playAudioCue } from '../utils/audioCueEngine';
import { formatUserError, readJsonSafe } from '../utils/format';

interface FloatingReaction {
  id: string;
  emoji: string;
  offsetPct: number;
}

interface ProfileUpdatePayload {
  displayName: string;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  avatarColor: string;
  links: ProfileLinks;
}

interface AddPodcastPayload {
  title: string;
  showName: string;
  guest: string;
  topic: PodcastEpisode['topic'];
  durationMinutes: number;
  durationSeconds?: number;
  summary: string;
  audioUrl?: string;
}

interface StudioContextValue {
  viewMode: AppViewMode;
  viewerSubTab: ViewerSubTab;
  setViewerSubTab: (tab: ViewerSubTab) => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  activeTopicFilter: string;
  setActiveTopicFilter: (topic: string) => void;
  setRole: (role: AppViewMode) => void;

  socketId: string | null;
  connected: boolean;
  hasConnectedOnce: boolean;
  isBrowserOnline: boolean;
  connectionError: string | null;
  reconnectSocket: () => void;
  actorHeaders: () => Record<string, string>;
  channels: BroadcastChannelState[];
  activeChannelId: string;
  activeChannel: BroadcastChannelState | null;
  participants: RoomParticipant[];
  connectedUsers: ConnectedUserSnapshot[];
  messages: ChatMessage[];
  typingUser: string | null;
  floatingReactions: FloatingReaction[];

  preferredMediaChannel: 'video' | 'audio';
  setPreferredMediaChannel: (mode: 'video' | 'audio') => void;

  localBroadcasterStream: MediaStream | null;
  remoteStageStream: MediaStream | null;
  effectiveStageStream: MediaStream | null;
  isSelfBroadcastingActiveChannel: boolean;
  multiviewStreams: Record<string, MediaStream>;
  guestStreams: Record<string, MediaStream>;
  localGuestStream: MediaStream | null;
  viewerAudioLevel: number;
  setViewerAudioLevel: (val: number) => void;
  stageMuted: boolean;
  setStageMuted: (muted: boolean) => void;
  rttMs: number | null;
  isBroadcasting: boolean;
  broadcastingChannelId: string | null;
  isPreviewingCamera: boolean;
  broadcasterMicMuted: boolean;
  broadcasterScreenSharing: boolean;
  isRecording: boolean;
  lastRecordingUrl: string | null;
  streamSourceMode: StreamSourceMode;
  setStreamSourceMode: (mode: StreamSourceMode) => void;
  videoDevices: MediaDeviceOption[];
  audioDevices: MediaDeviceOption[];
  selectedVideoDeviceId: string;
  setSelectedVideoDeviceId: (id: string) => void;
  selectedAudioDeviceId: string;
  setSelectedAudioDeviceId: (id: string) => void;
  refreshMediaDevices: () => Promise<void>;
  previewBroadcasterCamera: (labelName?: string, labelHost?: string) => Promise<void>;
  stopBroadcasterPreview: () => void;
  applyCaptureSourceChange: (
    nextMode: StreamSourceMode,
    nextVideoId?: string,
    nextAudioId?: string
  ) => Promise<void>;
  reconnectViewerStream: () => void;
  streamDiagnostics: StreamDiagnostics;

  guestJoined: boolean;
  guestMode: 'video' | 'audio';
  guestMuted: boolean;

  authReady: boolean;
  authToken: string | null;
  authUser: AuthUser | null;
  loginHistory: LoginEventRecord[];
  hasCreatorProfile: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register' | 'profile';
  authReason: string | null;
  openAuthModal: (tab?: 'login' | 'register' | 'profile', reason?: string | null) => void;
  closeAuthModal: () => void;
  loginWithGoogle: (rememberMe?: boolean) => Promise<boolean>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<boolean>;
  logoutAccount: () => Promise<void>;

  profileModalOpen: boolean;
  profileModalLoading: boolean;
  inspectedProfile: PublicUserProfile | null;
  openUserProfile: (profileId: string, fallback?: Partial<PublicUserProfile>) => Promise<void>;
  closeUserProfile: () => void;

  inviteModalOpen: boolean;
  inviteModalChannelId: string | null;
  openInviteModal: (channelId?: string | null) => void;
  closeInviteModal: () => void;
  inviteArrival: InviteArrival | null;
  dismissInviteArrival: () => void;

  podcastChannels: PodcastChannelItem[];
  podcastChannelsLoading: boolean;
  podcastChannelsError: string | null;
  refreshPodcastChannels: (force?: boolean) => Promise<void>;
  addPodcastChannelSub: (feedUrl: string, topic: PodcastChannelItem['topic']) => Promise<boolean>;
  removePodcastChannelSub: (id: string) => Promise<boolean>;
  saveChannelEpisodeToCatalog: (channel: PodcastChannelItem, ep: PodcastChannelEpisode) => Promise<boolean>;
  activePlayingAudioUrl: string | null;
  externalPlayingMeta: { title: string; showName: string; coverUrl?: string } | null;
  playExternalAudio: (item: {
    id: string;
    title: string;
    showName: string;
    audioUrl: string;
    coverUrl?: string;
    durationSeconds?: number;
  }) => Promise<void>;


  joinChannel: (channelId: string) => void;
  subscribeChannelMedia: (channelId: string) => void;
  createDynamicChannel: (name: string, topic: string) => void;
  deleteDynamicChannel: (channelId: string) => void;
  startLiveBroadcast: (channelId: string, name: string, topic: string, hostName: string) => Promise<void>;
  stopLiveBroadcast: () => void;
  toggleBroadcasterMic: () => void;
  toggleScreenShare: () => Promise<void>;
  toggleRecording: () => Promise<void>;
  updateChannelSettings: (channelId: string, settings: Record<string, unknown>) => void;

  sendChatMessage: (text: string, replyTo?: { username: string; text: string } | null) => void;
  emitTyping: (isTyping: boolean) => void;
  pinMessage: (messageId: string | null) => void;
  sendReaction: (emoji: string) => void;
  createPoll: (question: string, options: string[]) => void;
  submitVote: (optionIndex: number) => void;
  closePoll: () => void;
  myPollVote: number | null;
  lastClosedPoll: Poll | null;
  dismissClosedPoll: () => void;
  qaQuestions: QAQuestion[];
  myUpvotedQuestionIds: string[];
  submitQAQuestion: (text: string, anonymous?: boolean) => boolean;
  toggleQAUpvote: (questionId: string) => void;
  moderateQAQuestion: (questionId: string, action: QAModerationAction) => void;

  joinAsGuest: (mode: 'video' | 'audio') => Promise<void>;
  leaveGuestMode: () => void;
  toggleGuestMute: () => void;
  removeGuestAsHost: (guestId: string) => void;

  platformStats: PlatformStats | null;
  sessions: BroadcastSession[];
  refreshAdminData: () => Promise<void>;
  performAdminAction: (action: 'kick' | 'promote', targetId: string) => void;
  moderationState: UserModerationState | null;
  activeUxTip: UXTipCard | null;
  dismissUxTip: () => void;
  helpWidgetOpen: boolean;
  setHelpWidgetOpen: (open: boolean) => void;
  helpButtonHidden: boolean;
  setHelpButtonHidden: (hidden: boolean) => void;
  reportUxFriction: (payload: {
    screen: string;
    intent: string;
    dropOffStep: string;
    resolution?: string;
    triggerType: UXFrictionEvent['triggerType'];
  }) => void;
  botDashboard: BotDashboardSnapshot | null;
  setBotDashboard: (snapshot: BotDashboardSnapshot) => void;
  refreshBotDashboard: () => Promise<void>;

  episodes: (PodcastEpisode & { likedByMe?: boolean })[];
  playlists: PodcastPlaylist[];
  podcastSummary: PodcastSummary;
  podcastSearch: string;
  setPodcastSearch: (q: string) => void;
  podcastTopic: string;
  setPodcastTopic: (topic: string) => void;
  podcastSort: 'newest' | 'plays' | 'likes' | 'duration';
  setPodcastSort: (sort: 'newest' | 'plays' | 'likes' | 'duration') => void;
  activePlaylistId: string;
  setActivePlaylistId: (id: string) => void;
  selectedEpisode: (PodcastEpisode & { likedByMe?: boolean }) | null;
  selectEpisode: (episode: PodcastEpisode & { likedByMe?: boolean }) => void;
  isPodcastPlaying: boolean;
  podcastPositionSec: number;
  podcastDurationOverrideSec: number | null;
  podcastVolume: number;
  setPodcastVolume: (vol: number) => void;
  togglePodcastPlayback: (episode?: PodcastEpisode & { likedByMe?: boolean }) => void;
  seekPodcast: (sec: number) => void;
  toggleLikeEpisode: (episodeId: string) => Promise<void>;
  addEpisodeComment: (episodeId: string, text: string) => Promise<boolean>;
  createPlaylist: (name: string, initialEpisodeId?: string) => Promise<boolean>;
  toggleEpisodeInPlaylist: (playlistId: string, episodeId: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  publishPodcastEpisode: (payload: AddPodcastPayload) => Promise<boolean>;
  importPodcastRssFeed: (feedUrl: string, topic: PodcastEpisode['topic']) => Promise<boolean>;
  uploadStudioMedia: (blob: Blob, mimeType?: string) => Promise<string | null>;
  cuePodcastToChannel: (episodeId: string) => void;
  cueAudioToChannel: (
    episode: {
      id: string;
      title: string;
      showName: string;
      host: string;
      audioUrl: string;
      coverUrl?: string;
      durationSeconds?: number;
      topic?: string;
    },
    channelId?: string
  ) => void;
  clearCuedAudioFromChannel: (channelId?: string) => void;
  lastFiredStinger: AudioCueEvent | null;
  triggerAudioCueOnChannel: (cueId: string, channelId?: string) => boolean;
  addPodcastModalOpen: boolean;
  setAddPodcastModalOpen: (open: boolean) => void;

  toasts: ToastItem[];
  notify: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const clientActorIdRef = useRef<string>(`listener_${Math.random().toString(36).slice(2, 10)}`);

  const [viewMode, setViewModeState] = useState<AppViewMode>('viewer');
  const [viewerSubTab, setViewerSubTab] = useState<ViewerSubTab>('stage');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTopicFilter, setActiveTopicFilter] = useState<string>('all');

  const [socketId, setSocketId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [hasConnectedOnce, setHasConnectedOnce] = useState(false);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [channels, setChannels] = useState<BroadcastChannelState[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string>('main-stage');
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [connectedUsers, setConnectedUsers] = useState<ConnectedUserSnapshot[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [myPollVote, setMyPollVote] = useState<number | null>(null);
  const [lastClosedPoll, setLastClosedPoll] = useState<Poll | null>(null);
  const [qaQuestions, setQaQuestions] = useState<QAQuestion[]>([]);
  const [myUpvotedQuestionIds, setMyUpvotedQuestionIds] = useState<string[]>([]);

  const [preferredMediaChannel, setPreferredMediaChannel] = useState<'video' | 'audio'>('video');

  // WebRTC Media & Diagnostics
  const [localBroadcasterStream, setLocalBroadcasterStream] = useState<MediaStream | null>(null);
  const [remoteStageStream, setRemoteStageStream] = useState<MediaStream | null>(null);
  const [multiviewStreams, setMultiviewStreams] = useState<Record<string, MediaStream>>({});
  const [guestStreams, setGuestStreams] = useState<Record<string, MediaStream>>({});
  const [localGuestStream, setLocalGuestStream] = useState<MediaStream | null>(null);
  const [viewerAudioLevel, setViewerAudioLevel] = useState(85);
  const [stageMuted, setStageMuted] = useState(true);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [streamResolution, setStreamResolution] = useState<string | null>(null);
  const [streamFps, setStreamFps] = useState<number | null>(null);
  const [streamBitrateKbps, setStreamBitrateKbps] = useState<number | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastingChannelId, setBroadcastingChannelId] = useState<string | null>(null);
  const [isPreviewingCamera, setIsPreviewingCamera] = useState(false);
  const [broadcasterMicMuted, setBroadcasterMicMuted] = useState(false);
  const [broadcasterScreenSharing, setBroadcasterScreenSharing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);

  const [streamSourceMode, setStreamSourceMode] = useState<StreamSourceMode>('camera');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceOption[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [captureKindLabel, setCaptureKindLabel] = useState<string>('idle');
  const [viewerPeerState, setViewerPeerState] = useState<RTCPeerConnectionState | 'idle'>('idle');
  const [viewerIceState, setViewerIceState] = useState<RTCIceConnectionState | 'idle'>('idle');
  const [broadcasterPeerCount, setBroadcasterPeerCount] = useState(0);
  const [streamError, setStreamError] = useState<string | null>(null);

  // Guest Stage
  const [guestJoined, setGuestJoined] = useState(false);
  const [guestMode, setGuestMode] = useState<'video' | 'audio'>('audio');
  const [guestMuted, setGuestMuted] = useState(false);

  // Auth & Profile (Firebase Auth + Firestore)
  const [authReady, setAuthReady] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginEventRecord[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'profile'>('login');
  const [authReason, setAuthReason] = useState<string | null>(null);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  const interactiveLoginInFlightRef = useRef<boolean>(false);

  // Public Profile Modal
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalLoading, setProfileModalLoading] = useState(false);
  const [inspectedProfile, setInspectedProfile] = useState<PublicUserProfile | null>(null);

  // Invite & Promo Modal + Arrival Banner
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteModalChannelId, setInviteModalChannelId] = useState<string | null>(null);
  const [inviteArrival, setInviteArrival] = useState<InviteArrival | null>(null);

  // Real RSS Podcast Channels & unified inline audio tracking
  const [podcastChannels, setPodcastChannels] = useState<PodcastChannelItem[]>([]);
  const [podcastChannelsLoading, setPodcastChannelsLoading] = useState(false);
  const [podcastChannelsError, setPodcastChannelsError] = useState<string | null>(null);
  const [activePlayingAudioUrl, setActivePlayingAudioUrl] = useState<string | null>(null);
  const [externalPlayingMeta, setExternalPlayingMeta] = useState<{
    title: string;
    showName: string;
    coverUrl?: string;
  } | null>(null);
  const [lastFiredStinger, setLastFiredStinger] = useState<AudioCueEvent | null>(null);

  // Admin & Bot Orchestrator
  const [platformStats, setPlatformStats] = useState<PlatformStats | null>(null);
  const [sessions, setSessions] = useState<BroadcastSession[]>([]);
  const [moderationState, setModerationState] = useState<UserModerationState | null>(null);
  const [activeUxTip, setActiveUxTip] = useState<UXTipCard | null>(null);
  const [helpWidgetOpen, setHelpWidgetOpen] = useState(false);
  const [helpButtonHidden, setHelpButtonHiddenState] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('sbh_help_hidden') === '1';
    } catch {
      return false;
    }
  });
  const setHelpButtonHidden = useCallback((hidden: boolean) => {
    setHelpButtonHiddenState(hidden);
    try {
      if (typeof window !== 'undefined') {
        if (hidden) window.localStorage.setItem('sbh_help_hidden', '1');
        else window.localStorage.removeItem('sbh_help_hidden');
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);
  const [botDashboard, setBotDashboard] = useState<BotDashboardSnapshot | null>(null);

  // Podcasts
  const [episodes, setEpisodes] = useState<(PodcastEpisode & { likedByMe?: boolean })[]>([]);
  const [playlists, setPlaylists] = useState<PodcastPlaylist[]>([]);
  const [podcastSummary, setPodcastSummary] = useState<PodcastSummary>({
    totalEpisodes: 0,
    uniqueShows: 0,
    totalPlays: 0,
    totalLikes: 0,
    totalHours: 0,
  });
  const [podcastSearch, setPodcastSearch] = useState('');
  const [podcastTopic, setPodcastTopic] = useState('all');
  const [podcastSort, setPodcastSort] = useState<'newest' | 'plays' | 'likes' | 'duration'>('newest');
  const [activePlaylistId, setActivePlaylistId] = useState('all');
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);
  const [isPodcastPlaying, setIsPodcastPlaying] = useState(false);
  const [podcastPositionSec, setPodcastPositionSec] = useState(0);
  const [podcastDurationOverrideSec, setPodcastDurationOverrideSec] = useState<number | null>(null);
  const [podcastVolume, setPodcastVolume] = useState(80);
  const [addPodcastModalOpen, setAddPodcastModalOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Refs
  const socketRef = useRef<Socket | null>(null);
  const rtcConfigRef = useRef<RTCConfiguration>({
    iceServers: DEFAULT_ICE_SERVERS,
    iceTransportPolicy: 'all',
  });
  const activeChannelIdRef = useRef(activeChannelId);
  const broadcastingChannelIdRef = useRef<string | null>(broadcastingChannelId);
  const channelsRef = useRef<BroadcastChannelState[]>([]);
  const multiviewStreamsRef = useRef<Record<string, MediaStream>>({});
  const authTokenRef = useRef<string | null>(authToken);
  const authUserRef = useRef<AuthUser | null>(authUser);
  const localBroadcasterStreamRef = useRef<MediaStream | null>(null);
  const captureKindRef = useRef<string>('idle');
  const lastRecordingUrlRef = useRef<string | null>(null);
  const applyCaptureSourceChangeRef = useRef<
    ((nextMode: StreamSourceMode, nextVideoId?: string, nextAudioId?: string) => Promise<void>) | null
  >(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const canvasCleanupRef = useRef<(() => void) | null>(null);
  const localGuestStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef<number>(0);
  const broadcasterPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerBroadcasterRef = useRef<Map<string, string>>(new Map());
  const watchRequestCooldownRef = useRef<Map<string, number>>(new Map());
  const guestOutgoingPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const guestIncomingPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceCandidatesRef = useRef<Map<RTCPeerConnection, RTCIceCandidateInit[]>>(new Map());
  const bytesTrackerRef = useRef<{ bytes: number; timestamp: number } | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const stingerTimerRef = useRef<number | null>(null);
  const podcastPlayerRef = useRef<RealPodcastAudioPlayer | null>(null);
  const stageMutedRef = useRef<boolean>(stageMuted);
  const viewerAudioLevelRef = useRef<number>(viewerAudioLevel);
  const initialDeepLinkAppliedRef = useRef<boolean>(false);
  const initialInviteCapturedRef = useRef<boolean>(false);
  const trackedInviteJoinCodeRef = useRef<string | null>(null);

  useEffect(() => {
    activeChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);
  useEffect(() => {
    broadcastingChannelIdRef.current = broadcastingChannelId;
  }, [broadcastingChannelId]);
  useEffect(() => {
    channelsRef.current = channels;
  }, [channels]);
  useEffect(() => {
    multiviewStreamsRef.current = multiviewStreams;
  }, [multiviewStreams]);
  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);
  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);
  useEffect(() => {
    captureKindRef.current = captureKindLabel;
  }, [captureKindLabel]);
  useEffect(() => {
    stageMutedRef.current = stageMuted;
  }, [stageMuted]);
  useEffect(() => {
    viewerAudioLevelRef.current = viewerAudioLevel;
  }, [viewerAudioLevel]);
  useEffect(() => {
    return () => {
      if (lastRecordingUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(lastRecordingUrlRef.current);
      }
    };
  }, []);

  const notify = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts(prev => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const hasCreatorProfile = Boolean(authUser && authUser.profileCompleted);

  const actorHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      'x-client-id': authUserRef.current?.id || clientActorIdRef.current,
      'x-client-name': authUserRef.current?.displayName || 'Guest Listener',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (authTokenRef.current) {
      headers.Authorization = `Bearer ${authTokenRef.current}`;
    }
    return headers;
  }, []);

  const refreshMediaDevices = useCallback(async () => {
    try {
      const { videoDevices: vids, audioDevices: auds } = await enumerateStudioDevices();
      setVideoDevices(vids);
      setAudioDevices(auds);
      setSelectedVideoDeviceId(prev => prev || vids[0]?.deviceId || '');
      setSelectedAudioDeviceId(prev => prev || auds[0]?.deviceId || '');
    } catch {
      // Ignore browser device enumeration restrictions
    }
  }, []);

  const refreshIceConfig = useCallback(async (tokenOverride?: string | null) => {
    try {
      const rtcRes = await fetch('/api/rtc-config', { credentials: 'include' });
      if (rtcRes.ok) {
        const rtcData = await readJsonSafe<{
          iceServers?: RTCIceServer[];
          iceTransportPolicy?: RTCIceTransportPolicy;
        }>(rtcRes);
        if (rtcData?.iceServers && Array.isArray(rtcData.iceServers)) {
          rtcConfigRef.current = {
            iceServers: rtcData.iceServers,
            iceTransportPolicy: rtcData.iceTransportPolicy || 'all',
          };
        }
      }
      const token = tokenOverride !== undefined ? tokenOverride : authTokenRef.current;
      if (token || authUserRef.current) {
        const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const iceRes = await fetch('/api/ice', { credentials: 'include', headers });
        if (iceRes.ok) {
          const creds = await readJsonSafe<{
            iceServers?: RTCIceServer[];
            iceTransportPolicy?: RTCIceTransportPolicy;
            username?: string;
            credential?: string;
            urls?: string[];
          }>(iceRes);
          if (creds?.iceServers && Array.isArray(creds.iceServers)) {
            rtcConfigRef.current = {
              iceServers: creds.iceServers,
              iceTransportPolicy: creds.iceTransportPolicy || 'all',
            };
          } else if (creds?.username && creds?.credential && Array.isArray(creds?.urls) && creds.urls.length > 0) {
            rtcConfigRef.current = {
              iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                {
                  urls: creds.urls,
                  username: creds.username,
                  credential: creds.credential,
                },
              ],
              iceTransportPolicy: 'all',
            };
          }
        }
      }
    } catch {
      // Fallback to default STUN configuration
    }
  }, []);

  const syncBackendSession = useCallback(async (idToken: string, user: AuthUser) => {
    try {
      await fetch('/api/auth/firebase-session', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          displayName: user.displayName,
          tagline: user.tagline,
          bio: user.bio,
          favoriteTopic: user.favoriteTopic,
          avatarColor: user.avatarColor,
          links: user.links,
          profileCompleted: user.profileCompleted,
          rememberMe: user.rememberMe !== false,
        }),
      });
    } catch {
      // Non-fatal; Bearer token remains valid on requests
    }
  }, []);

  useEffect(() => {
    refreshIceConfig();
    const iceRefreshTimer = window.setInterval(() => {
      refreshIceConfig();
    }, 45 * 60 * 1000);

    const unsubscribeAuth = onIdTokenChanged(auth, async fbUser => {
      firebaseUserRef.current = fbUser;
      if (!fbUser) {
        setAuthToken(null);
        setAuthUser(null);
        setLoginHistory([]);
        refreshIceConfig(null);
        setAuthReady(true);
        return;
      }

      try {
        const idToken = await fbUser.getIdToken();
        setAuthToken(idToken);

        if (!interactiveLoginInFlightRef.current) {
          const { user, loginHistory: history } = await syncFirebaseLoginAndProfile(fbUser, {
            recordLoginEvent: false,
          });
          setAuthUser(user);
          setLoginHistory(history);
          await syncBackendSession(idToken, user);
        }

        refreshIceConfig(idToken);
        if (socketRef.current) {
          socketRef.current.emit('auth:authenticate', { token: idToken });
        }
      } catch (err) {
        console.error('Firebase auth state sync failed:', err);
        const raw = err instanceof Error ? err.message.toLowerCase() : '';
        if (raw.includes('permission') || raw.includes('quota')) {
          notify(formatUserError(err, 'Unable to sync your account right now.'), 'error');
        }
      } finally {
        setAuthReady(true);
      }
    });

    refreshMediaDevices();
    return () => {
      unsubscribeAuth();
      window.clearInterval(iceRefreshTimer);
    };
  }, [refreshMediaDevices, refreshIceConfig, syncBackendSession, notify]);

  // Real HTML5 Audio Podcast Player lifecycle (shared by catalog + live RSS channels)
  const getAudioPlayer = useCallback(() => {
    if (!podcastPlayerRef.current) {
      podcastPlayerRef.current = new RealPodcastAudioPlayer({
        onTimeUpdate: sec => setPodcastPositionSec(sec),
        onDurationLoaded: sec => setPodcastDurationOverrideSec(sec),
        onEnded: () => {
          setIsPodcastPlaying(false);
          setActivePlayingAudioUrl(null);
        },
        onPlaybackError: msg => {
          setIsPodcastPlaying(false);
          setActivePlayingAudioUrl(null);
          notify(msg, 'error');
        },
      });
    }
    return podcastPlayerRef.current;
  }, [notify]);

  useEffect(() => {
    podcastPlayerRef.current?.setVolume(podcastVolume);
  }, [podcastVolume]);

  useEffect(() => {
    return () => {
      podcastPlayerRef.current?.stop();
      if (stingerTimerRef.current) {
        window.clearTimeout(stingerTimerRef.current);
      }
    };
  }, []);

  const refreshPodcastChannels = useCallback(async (force = false) => {
    setPodcastChannelsLoading(true);
    setPodcastChannelsError(null);
    try {
      const res = await fetch(`/api/podcast-channels${force ? '?refresh=1' : ''}`, {
        credentials: 'include',
      });
      const data = await readJsonSafe<{ channels?: PodcastChannelItem[]; error?: string }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load podcast channels.');
      }
      setPodcastChannels(Array.isArray(data.channels) ? data.channels : []);
    } catch (err) {
      setPodcastChannelsError(formatUserError(err, 'Unable to reach podcast RSS feeds right now.'));
    } finally {
      setPodcastChannelsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPodcastChannels(false);
  }, [refreshPodcastChannels]);

  const addPodcastChannelSub = useCallback(
    async (feedUrl: string, topic: PodcastChannelItem['topic']): Promise<boolean> => {
      const clean = feedUrl.trim();
      if (!clean) {
        notify('Enter a valid podcast RSS feed URL.', 'error');
        return false;
      }
      try {
        const res = await fetch('/api/podcast-channels', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({ feedUrl: clean, topic }),
        });
        const data = await readJsonSafe<{ channel?: PodcastChannelItem; error?: string }>(res);
        if (!res.ok) {
          if (res.status === 401) {
            setAuthModalTab('login');
            setAuthReason('Sign in to add custom podcast RSS channels.');
            setAuthModalOpen(true);
          }
          notify(data.error || 'Unable to add podcast channel.', 'error');
          return false;
        }
        if (data.channel) {
          const added = data.channel;
          setPodcastChannels(prev => {
            const exists = prev.some(ch => ch.id === added.id);
            return exists ? prev.map(ch => (ch.id === added.id ? added : ch)) : [...prev, added];
          });
          notify(`Subscribed to ${added.title}.`, 'success');
        }
        return true;
      } catch (err) {
        notify(formatUserError(err, 'Failed to add podcast channel.'), 'error');
        return false;
      }
    },
    [actorHeaders, notify]
  );

  const removePodcastChannelSub = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/podcast-channels/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: actorHeaders(),
        });
        const data = await readJsonSafe<{ error?: string }>(res);
        if (!res.ok) {
          if (res.status === 401) {
            setAuthModalTab('login');
            setAuthReason('Sign in to manage podcast channels.');
            setAuthModalOpen(true);
          }
          notify(data.error || 'Unable to remove podcast channel.', 'error');
          return false;
        }
        setPodcastChannels(prev => prev.filter(ch => ch.id !== id));
        notify('Podcast channel removed.', 'info');
        return true;
      } catch (err) {
        notify(formatUserError(err, 'Failed to remove podcast channel.'), 'error');
        return false;
      }
    },
    [actorHeaders, notify]
  );

  const saveChannelEpisodeToCatalog = useCallback(
    async (channel: PodcastChannelItem, ep: PodcastChannelEpisode): Promise<boolean> => {
      try {
        const res = await fetch('/api/podcast-channels/save-episode', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({
            title: ep.title,
            showName: channel.title,
            host: channel.author || channel.title,
            audioUrl: ep.audioUrl,
            coverUrl: ep.coverUrl || channel.artworkUrl,
            feedUrl: channel.feedUrl,
            publishedAt: ep.publishedAt,
            summary: ep.summary,
            durationSeconds: ep.durationSeconds,
            topic: channel.topic,
          }),
        });
        const data = await readJsonSafe<{ episode?: PodcastEpisode; alreadySaved?: boolean; error?: string }>(
          res
        );
        if (!res.ok) {
          if (res.status === 401) {
            setAuthModalTab('login');
            setAuthReason('Sign in to save podcast episodes to the catalog.');
            setAuthModalOpen(true);
          }
          notify(data.error || 'Could not save episode to catalog.', 'error');
          return false;
        }
        notify(
          data.alreadySaved ? 'Episode is already in the catalog.' : `Saved "${ep.title}" to catalog.`,
          data.alreadySaved ? 'info' : 'success'
        );
        return true;
      } catch (err) {
        notify(formatUserError(err, 'Failed to save episode.'), 'error');
        return false;
      }
    },
    [actorHeaders, notify]
  );

  const playExternalAudio = useCallback(
    async (item: {
      id: string;
      title: string;
      showName: string;
      audioUrl: string;
      coverUrl?: string;
      durationSeconds?: number;
    }) => {
      const player = getAudioPlayer();
      if (isPodcastPlaying && activePlayingAudioUrl === item.audioUrl) {
        player.pause();
        setIsPodcastPlaying(false);
        return;
      }
      setExternalPlayingMeta({
        title: item.title,
        showName: item.showName,
        coverUrl: item.coverUrl,
      });
      setActivePlayingAudioUrl(item.audioUrl);
      setPodcastPositionSec(0);
      setPodcastDurationOverrideSec(item.durationSeconds || null);
      const started = await player.play(item.audioUrl, podcastVolume, 0);
      setIsPodcastPlaying(started);
      if (!started) {
        setActivePlayingAudioUrl(null);
      }
    },
    [getAudioPlayer, isPodcastPlaying, activePlayingAudioUrl, podcastVolume]
  );

  // Browser online/offline & unhandled promise rejection recovery
  useEffect(() => {
    const onOnline = () => {
      setIsBrowserOnline(true);
      if (socketRef.current && !socketRef.current.connected) {
        socketRef.current.connect();
      }
    };
    const onOffline = () => {
      setIsBrowserOnline(false);
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const name =
        typeof reason === 'object' && reason ? String((reason as { name?: unknown }).name || '') : '';
      const msg = reason instanceof Error ? reason.message : String(reason || '');
      const lower = msg.toLowerCase();
      if (
        name === 'AbortError' ||
        lower.includes('websocket') ||
        lower.includes('hmr') ||
        lower.includes('vite') ||
        lower.includes('popup-closed-by-user') ||
        lower.includes('cancelled-popup-request')
      ) {
        return;
      }
      console.error('Unhandled promise rejection:', reason);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);

  // Capture invite query parameters once on arrival and track click
  useEffect(() => {
    if (initialInviteCapturedRef.current || typeof window === 'undefined') return;
    initialInviteCapturedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const rawRef = (params.get('ref') || '').trim().toLowerCase();
    const rawFrom = (params.get('from') || '').trim().slice(0, 40);
    const targetChannel = (params.get('channel') || 'main-stage').trim().slice(0, 64) || 'main-stage';

    if (!rawRef && !rawFrom) return;

    const validRef = /^[a-z0-9_-]{3,32}$/.test(rawRef) ? rawRef : '';
    if (validRef) {
      setInviteArrival({
        code: validRef,
        channelId: targetChannel,
        inviterName: rawFrom || null,
        tagline: null,
      });
      fetch('/api/invites/track', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...actorHeaders() },
        body: JSON.stringify({ code: validRef, channelId: targetChannel, event: 'click' }),
      })
        .then(async res => {
          if (!res.ok) return;
          const data = await readJsonSafe<{ invite?: InviteRecord }>(res);
          const inv = data?.invite;
          if (inv) {
            setInviteArrival({
              code: inv.code,
              channelId: inv.channelId || targetChannel,
              inviterName: inv.inviterName || rawFrom || null,
              tagline: inv.customTagline || null,
            });
          }
        })
        .catch(() => {});
    } else if (rawFrom) {
      setInviteArrival({
        code: '',
        channelId: targetChannel,
        inviterName: rawFrom,
        tagline: null,
      });
    }

    params.delete('ref');
    params.delete('from');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    try {
      window.history.replaceState({}, '', nextUrl);
    } catch {
      // Ignore history API restrictions in sandboxed iframes
    }
  }, [actorHeaders]);

  // Track invite join conversion once when an invited visitor is signed in
  useEffect(() => {
    const code = inviteArrival?.code;
    if (!authUser?.id || !code || trackedInviteJoinCodeRef.current === code) return;
    trackedInviteJoinCodeRef.current = code;
    fetch('/api/invites/track', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...actorHeaders() },
      body: JSON.stringify({ code, channelId: inviteArrival.channelId, event: 'join' }),
    }).catch(() => {});
  }, [authUser?.id, inviteArrival, actorHeaders]);

  const reconnectSocket = useCallback(() => {
    const s = socketRef.current;
    if (!s) return;
    setConnectionError(null);
    if (s.connected) {
      notify('Live connection is already active.', 'info');
      return;
    }
    s.connect();
    notify('Reconnecting to live studio server...', 'info');
  }, [notify]);

  const fetchPodcasts = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (podcastTopic && podcastTopic !== 'all') params.set('topic', podcastTopic);
      if (activePlaylistId && activePlaylistId !== 'all') params.set('playlist', activePlaylistId);
      if (podcastSearch.trim()) params.set('q', podcastSearch.trim());
      if (podcastSort) params.set('sort', podcastSort);

      const res = await fetch(`/api/podcasts?${params.toString()}`, {
        credentials: 'include',
        headers: actorHeaders(),
      });
      if (!res.ok) return;
      const data = await readJsonSafe<{
        episodes?: (PodcastEpisode & { likedByMe?: boolean })[];
        playlists?: PodcastPlaylist[];
        summary?: PodcastSummary;
      }>(res);
      if (!data) return;
      setEpisodes(Array.isArray(data.episodes) ? data.episodes : []);
      if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
      if (data.summary) setPodcastSummary(data.summary);
      setSelectedEpisodeId(prev => {
        if (prev && Array.isArray(data.episodes) && data.episodes.some((e: PodcastEpisode) => e.id === prev)) {
          return prev;
        }
        return data.episodes?.[0]?.id || null;
      });
    } catch {
      // Ignore network hiccup
    }
  }, [podcastTopic, activePlaylistId, podcastSearch, podcastSort, actorHeaders]);

  useEffect(() => {
    fetchPodcasts();
  }, [fetchPodcasts]);

  const selectedEpisode = useMemo(() => {
    if (!episodes.length) return null;
    return episodes.find(e => e.id === selectedEpisodeId) || episodes[0] || null;
  }, [episodes, selectedEpisodeId]);

  const queueOrAddIceCandidate = useCallback(
    async (pc: RTCPeerConnection, candidate: RTCIceCandidateInit) => {
      if (!pc.remoteDescription) {
        const list = pendingIceCandidatesRef.current.get(pc) || [];
        list.push(candidate);
        pendingIceCandidatesRef.current.set(pc, list);
        return;
      }
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore stale candidate
      }
    },
    []
  );

  const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingIceCandidatesRef.current.get(pc);
    if (!queued || queued.length === 0) return;
    pendingIceCandidatesRef.current.delete(pc);
    for (const c of queued) {
      try {
        await pc.addIceCandidate(c);
      } catch {
        // Ignore invalid candidate
      }
    }
  }, []);

  const closeViewerPeerForChannel = useCallback((channelId: string) => {
    const pc = viewerPeersRef.current.get(channelId);
    if (pc) {
      pendingIceCandidatesRef.current.delete(pc);
      pc.close();
      viewerPeersRef.current.delete(channelId);
    }
    viewerPeerBroadcasterRef.current.delete(channelId);
    watchRequestCooldownRef.current.delete(channelId);
    setMultiviewStreams(prev => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
    if (channelId === activeChannelIdRef.current) {
      setRemoteStageStream(null);
      setViewerPeerState('idle');
      setViewerIceState('idle');
      setStreamResolution(null);
      setStreamFps(null);
      setStreamBitrateKbps(null);
    }
  }, []);

  const closeGuestIncomingPeer = useCallback((guestId: string) => {
    const pc = guestIncomingPeersRef.current.get(guestId);
    if (pc) {
      pendingIceCandidatesRef.current.delete(pc);
      pc.close();
      guestIncomingPeersRef.current.delete(guestId);
    }
    setGuestStreams(prev => {
      if (!prev[guestId]) return prev;
      const next = { ...prev };
      delete next[guestId];
      return next;
    });
  }, []);

  const requestChannelStream = useCallback(
    (s: Socket, ch: BroadcastChannelState, force = false) => {
      if (!ch.isLive || !ch.broadcasterId || ch.broadcasterId === s.id) return;
      const existingPc = viewerPeersRef.current.get(ch.id);
      const existingBc = viewerPeerBroadcasterRef.current.get(ch.id);
      const isHealthy =
        existingPc &&
        existingBc === ch.broadcasterId &&
        existingPc.connectionState !== 'failed' &&
        existingPc.connectionState !== 'closed' &&
        existingPc.connectionState !== 'disconnected';

      if (!force && isHealthy) return;

      const lastReq = watchRequestCooldownRef.current.get(ch.id) || 0;
      if (!force && existingBc === ch.broadcasterId && Date.now() - lastReq < 1500) {
        return;
      }

      if (existingPc && (force || existingBc !== ch.broadcasterId || !isHealthy)) {
        closeViewerPeerForChannel(ch.id);
      }

      watchRequestCooldownRef.current.set(ch.id, Date.now());
      viewerPeerBroadcasterRef.current.set(ch.id, ch.broadcasterId);
      setStreamError(null);
      s.emit('watch-stream', { channelId: ch.id, broadcasterId: ch.broadcasterId });
    },
    [closeViewerPeerForChannel]
  );

  // Socket.IO connection & real-time signaling handlers
  useEffect(() => {
    let activeSocket: Socket | null = null;
    let cancelled = false;

    const setupSocket = async () => {
      let targetUrl = '';
      try {
        const res = await fetch('/api/runtime-config', { credentials: 'include' });
        if (res.ok) {
          const cfg = await readJsonSafe<{ socketUrl?: string }>(res);
          if (cfg?.socketUrl && typeof cfg.socketUrl === 'string') {
            targetUrl = cfg.socketUrl;
          }
        }
      } catch {
        // Default same-origin
      }
      if (cancelled) return;

      const s = targetUrl
        ? io(targetUrl, { withCredentials: true })
        : io({ withCredentials: true });
      activeSocket = s;
      socketRef.current = s;

      s.on('connect', () => {
        setConnected(true);
        setHasConnectedOnce(true);
        setConnectionError(null);
        setSocketId(s.id || null);
        if (authTokenRef.current) {
          s.emit('auth:authenticate', { token: authTokenRef.current });
        }
        if (!initialDeepLinkAppliedRef.current) {
          initialDeepLinkAppliedRef.current = true;
          const deepLinkedChannel = new URLSearchParams(window.location.search).get('channel');
          if (deepLinkedChannel && deepLinkedChannel !== 'main-stage') {
            s.emit('channel:join', { channelId: deepLinkedChannel });
          }
        } else if (activeChannelIdRef.current && activeChannelIdRef.current !== 'main-stage') {
          s.emit('channel:join', { channelId: activeChannelIdRef.current });
        }
      });

      s.on('disconnect', () => {
        setConnected(false);
      });

      s.on('connect_error', (err: Error) => {
        setConnected(false);
        const msg = err?.message ? formatUserError(err, 'Unable to reach the live studio server.') : 'Unable to reach the live studio server.';
        setConnectionError(msg);
      });

      s.on('channel:not-found', ({ message }: { channelId?: string; message?: string }) => {
        notify(message || 'That channel is no longer available. Returned to Main Channel.', 'info');
      });

      s.on('serverError', ({ message }: { message: string }) => {
        setStreamError(message || null);
        notify(message || 'Server error occurred.', 'error');
      });

      s.on('auth:required', ({ message }: { message?: string }) => {
        setAuthReason(message || 'Log in and complete your creator profile to continue.');
        setAuthModalTab('login');
        setAuthModalOpen(true);
      });

      s.on('auth:verified', ({ authenticated, user }: { authenticated: boolean; user: AuthUser | null }) => {
        if (authenticated && user) {
          setAuthUser(user);
        }
      });

      s.on('channels:sync', (list: BroadcastChannelState[]) => {
        if (!Array.isArray(list)) return;
        setChannels(list);
        list.forEach(ch => {
          if (!ch.isLive) {
            closeViewerPeerForChannel(ch.id);
          } else if (ch.id === activeChannelIdRef.current && ch.broadcasterId !== s.id) {
            requestChannelStream(s, ch);
          }
        });
      });

      s.on('channel:updated', (ch: BroadcastChannelState) => {
        setChannels(prev => {
          const exists = prev.some(c => c.id === ch.id);
          return exists ? prev.map(c => (c.id === ch.id ? ch : c)) : [...prev, ch];
        });
        if (!ch.isLive) {
          closeViewerPeerForChannel(ch.id);
          if (ch.id === broadcastingChannelIdRef.current) {
            broadcastingChannelIdRef.current = null;
            setBroadcastingChannelId(null);
            setIsBroadcasting(false);
          }
        } else if (ch.id === activeChannelIdRef.current && ch.broadcasterId !== s.id) {
          requestChannelStream(s, ch);
        }
      });

      s.on('stream-status', (state: { isLive?: boolean; channelId?: string | null; broadcasterId?: string | null }) => {
        if (state?.isLive && state.channelId === activeChannelIdRef.current && state.broadcasterId && state.broadcasterId !== s.id) {
          const matched = channelsRef.current.find(c => c.id === state.channelId);
          if (matched) requestChannelStream(s, matched);
        }
      });

      s.on('channel:deleted', ({ channelId }: { channelId: string }) => {
        setChannels(prev => prev.filter(c => c.id !== channelId));
        closeViewerPeerForChannel(channelId);
        if (channelId === broadcastingChannelIdRef.current) {
          broadcastingChannelIdRef.current = null;
          setBroadcastingChannelId(null);
          setIsBroadcasting(false);
        }
      });

      s.on(
        'channel:joined',
        (payload: {
          channel: BroadcastChannelState;
          chatHistory: ChatMessage[];
          participants: RoomParticipant[];
          qaQuestions?: QAQuestion[];
          myPollVote?: number | null;
          myUpvotedQuestionIds?: string[];
        }) => {
          const switchedChannel = payload.channel.id !== activeChannelIdRef.current;
          setActiveChannelId(payload.channel.id);
          setMessages(Array.isArray(payload.chatHistory) ? payload.chatHistory : []);
          setParticipants(Array.isArray(payload.participants) ? payload.participants : []);
          setQaQuestions(Array.isArray(payload.qaQuestions) ? payload.qaQuestions : []);
          setMyPollVote(typeof payload.myPollVote === 'number' ? payload.myPollVote : null);
          setMyUpvotedQuestionIds(
            Array.isArray(payload.myUpvotedQuestionIds) ? payload.myUpvotedQuestionIds : []
          );
          if (switchedChannel || payload.channel.activePoll) {
            setLastClosedPoll(null);
          }
          if (!payload.channel.isLive) {
            setRemoteStageStream(null);
          } else {
            const existingPc = viewerPeersRef.current.get(payload.channel.id);
            const sameBroadcaster =
              viewerPeerBroadcasterRef.current.get(payload.channel.id) === payload.channel.broadcasterId;
            if (existingPc && sameBroadcaster && multiviewStreamsRef.current[payload.channel.id]) {
              setRemoteStageStream(multiviewStreamsRef.current[payload.channel.id]);
            } else {
              setRemoteStageStream(null);
            }
          }

          if (payload.channel.isLive && payload.channel.broadcasterId && payload.channel.broadcasterId !== s.id) {
            requestChannelStream(s, payload.channel);
          }
          payload.channel.guests?.forEach(g => {
            if (g.socketId !== s.id) {
              s.emit('guest:watch', { channelId: payload.channel.id, guestId: g.socketId });
            }
          });
        }
      );

      s.on('channel:presence', (payload: { channelId: string; participants: RoomParticipant[] }) => {
        if (payload.channelId === activeChannelIdRef.current) {
          setParticipants(Array.isArray(payload.participants) ? payload.participants : []);
        }
      });

      s.on('platform:users', (snapshot: ConnectedUserSnapshot[]) => {
        if (Array.isArray(snapshot)) setConnectedUsers(snapshot);
      });

      s.on('newMessage', (msg: ChatMessage) => {
        if (!msg.channelId || msg.channelId === activeChannelIdRef.current) {
          setMessages(prev => {
            if (prev.some(m => m.id === msg.id)) return prev;
            return [...prev.slice(-79), msg];
          });
        }
      });

      s.on('chat:typing', (data: { channelId?: string; username: string; isTyping: boolean }) => {
        if (data.channelId && data.channelId !== activeChannelIdRef.current) return;
        if (data.isTyping) {
          setTypingUser(data.username);
          if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
          typingTimerRef.current = window.setTimeout(() => setTypingUser(null), 2200);
        } else {
          setTypingUser(null);
        }
      });

      s.on('channel:pinned', ({ channelId, pinnedMessage }: { channelId: string; pinnedMessage: ChatMessage | null }) => {
        setChannels(prev => prev.map(ch => (ch.id === channelId ? { ...ch, pinnedMessage } : ch)));
      });

      s.on('channel:stinger-fired', (evt: AudioCueEvent) => {
        if (!evt?.cueId) return;
        if (evt.channelId && evt.channelId !== activeChannelIdRef.current) return;
        setLastFiredStinger(evt);
        if (stingerTimerRef.current) window.clearTimeout(stingerTimerRef.current);
        stingerTimerRef.current = window.setTimeout(() => {
          setLastFiredStinger(null);
        }, Math.max(2600, Math.ceil((evt.durationSec || 2) * 1000) + 900));
        if (!stageMutedRef.current) {
          playAudioCue(evt.cueId, Math.max(25, viewerAudioLevelRef.current));
        }
      });

      s.on(
        'engagement:sync',
        (payload: {
          channelId: string;
          qaQuestions?: QAQuestion[];
          myPollVote?: number | null;
          myUpvotedQuestionIds?: string[];
        }) => {
          if (payload.channelId !== activeChannelIdRef.current) return;
          if (Array.isArray(payload.qaQuestions)) setQaQuestions(payload.qaQuestions);
          setMyPollVote(typeof payload.myPollVote === 'number' ? payload.myPollVote : null);
          if (Array.isArray(payload.myUpvotedQuestionIds)) {
            setMyUpvotedQuestionIds(payload.myUpvotedQuestionIds);
          }
        }
      );

      s.on(
        'newPoll',
        (payload: { channelId?: string; poll?: BroadcastChannelState['activePoll'] } | BroadcastChannelState['activePoll']) => {
          const isWrapped = Boolean(payload && typeof payload === 'object' && 'poll' in payload);
          const target = isWrapped
            ? (payload as { channelId?: string }).channelId || activeChannelIdRef.current
            : activeChannelIdRef.current;
          const poll = isWrapped
            ? (payload as { poll?: BroadcastChannelState['activePoll'] }).poll ?? null
            : (payload as BroadcastChannelState['activePoll']);
          setChannels(prev => prev.map(ch => (ch.id === target ? { ...ch, activePoll: poll } : ch)));
          if (target === activeChannelIdRef.current) {
            setMyPollVote(null);
            setLastClosedPoll(null);
          }
        }
      );

      s.on(
        'updateVotes',
        (payload: { channelId?: string; poll?: BroadcastChannelState['activePoll'] } | BroadcastChannelState['activePoll']) => {
          const isWrapped = Boolean(payload && typeof payload === 'object' && 'poll' in payload);
          const target = isWrapped
            ? (payload as { channelId?: string }).channelId || activeChannelIdRef.current
            : activeChannelIdRef.current;
          const poll = isWrapped
            ? (payload as { poll?: BroadcastChannelState['activePoll'] }).poll ?? null
            : (payload as BroadcastChannelState['activePoll']);
          setChannels(prev => prev.map(ch => (ch.id === target ? { ...ch, activePoll: poll } : ch)));
        }
      );

      s.on(
        'poll:voted',
        ({ channelId, optionIndex }: { channelId?: string; optionIndex: number }) => {
          if (!channelId || channelId === activeChannelIdRef.current) {
            setMyPollVote(optionIndex);
          }
        }
      );

      s.on('pollClosed', ({ channelId, finalPoll }: { channelId?: string; finalPoll?: Poll | null }) => {
        const target = channelId || activeChannelIdRef.current;
        setChannels(prev => prev.map(ch => (ch.id === target ? { ...ch, activePoll: null } : ch)));
        if (target === activeChannelIdRef.current) {
          setMyPollVote(null);
          if (finalPoll) setLastClosedPoll(finalPoll);
        }
      });

      s.on('qa:created', ({ channelId, question }: { channelId: string; question: QAQuestion }) => {
        if (channelId !== activeChannelIdRef.current || !question?.id) return;
        setQaQuestions(prev => {
          if (prev.some(q => q.id === question.id)) return prev;
          return [question, ...prev].slice(0, 100);
        });
      });

      s.on('qa:updated', ({ channelId, question }: { channelId: string; question: QAQuestion }) => {
        if (channelId !== activeChannelIdRef.current || !question?.id) return;
        setQaQuestions(prev => prev.map(q => (q.id === question.id ? question : q)));
      });

      s.on('qa:deleted', ({ channelId, questionId }: { channelId: string; questionId: string }) => {
        if (channelId !== activeChannelIdRef.current) return;
        setQaQuestions(prev => prev.filter(q => q.id !== questionId));
        setMyUpvotedQuestionIds(prev => prev.filter(id => id !== questionId));
      });

      s.on('qa:sync', ({ channelId, questions }: { channelId: string; questions: QAQuestion[] }) => {
        if (channelId !== activeChannelIdRef.current || !Array.isArray(questions)) return;
        setQaQuestions(questions);
      });

      s.on(
        'qa:upvote-state',
        ({ channelId, questionId, upvoted }: { channelId: string; questionId: string; upvoted: boolean }) => {
          if (channelId !== activeChannelIdRef.current) return;
          setMyUpvotedQuestionIds(prev => {
            const exists = prev.includes(questionId);
            if (upvoted && !exists) return [...prev, questionId];
            if (!upvoted && exists) return prev.filter(id => id !== questionId);
            return prev;
          });
        }
      );

      s.on('newEmoji', ({ emoji, channelId, id }: { emoji: string; channelId?: string; id: string }) => {
        if (channelId && channelId !== activeChannelIdRef.current) return;
        const item: FloatingReaction = {
          id: id || `${Date.now()}-${Math.random()}`,
          emoji,
          offsetPct: 14 + Math.random() * 72,
        };
        setFloatingReactions(prev => [...prev.slice(-14), item]);
        window.setTimeout(() => {
          setFloatingReactions(prev => prev.filter(r => r.id !== item.id));
        }, 2100);
      });

      s.on('analytics:update', (stats: PlatformStats) => {
        setPlatformStats(stats);
        if (Array.isArray(stats?.connectedUsers)) {
          setConnectedUsers(stats.connectedUsers);
        }
      });

      s.on('chat:moderation-state', (state: UserModerationState) => {
        if (state && (!state.channelId || state.channelId === activeChannelIdRef.current)) {
          setModerationState(state);
        }
      });

      s.on('ux:tip', (tip: UXTipCard) => {
        if (tip?.id) setActiveUxTip(tip);
      });

      s.on('bots:updated', (snapshot: BotDashboardSnapshot) => {
        if (snapshot?.settings) setBotDashboard(snapshot);
      });

      s.on('role:updated', ({ role }: { role: AppViewMode }) => {
        setViewModeState(role);
        notify(`Role updated to ${role}.`, 'success');
      });

      // Broadcaster -> Viewer WebRTC Signaling
      s.on('new-viewer', async ({ viewerId, channelId }: { viewerId: string; channelId?: string }) => {
        const stream = localBroadcasterStreamRef.current;
        if (!stream) return;
        try {
          const existing = broadcasterPeersRef.current.get(viewerId);
          if (existing) {
            pendingIceCandidatesRef.current.delete(existing);
            existing.close();
          }

          const pc = new RTCPeerConnection(rtcConfigRef.current);
          broadcasterPeersRef.current.set(viewerId, pc);
          setBroadcasterPeerCount(broadcasterPeersRef.current.size);

          stream.getTracks().forEach(track => pc.addTrack(track, stream));
          await tuneVideoSenderQuality(pc);

          pc.onicecandidate = e => {
            if (e.candidate) {
              s.emit('ice-candidate', { to: viewerId, candidate: e.candidate, channelId });
            }
          };
          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
              broadcasterPeersRef.current.delete(viewerId);
              setBroadcasterPeerCount(broadcasterPeersRef.current.size);
            }
          };
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          s.emit('offer', { to: viewerId, description: pc.localDescription, channelId });
        } catch (err) {
          setStreamError(err instanceof Error ? err.message : 'Failed to negotiate outgoing WebRTC offer.');
        }
      });

      s.on('viewer-left', ({ viewerId }: { viewerId: string }) => {
        const pc = broadcasterPeersRef.current.get(viewerId);
        if (pc) {
          pendingIceCandidatesRef.current.delete(pc);
          pc.close();
          broadcasterPeersRef.current.delete(viewerId);
          setBroadcasterPeerCount(broadcasterPeersRef.current.size);
        }
      });

      s.on(
        'offer',
        async ({ from, description, channelId }: { from: string; description: RTCSessionDescriptionInit; channelId?: string }) => {
          const chKey = channelId || activeChannelIdRef.current;
          try {
            const existing = viewerPeersRef.current.get(chKey);
            let pc: RTCPeerConnection;
            const isRenegotiation =
              existing &&
              viewerPeerBroadcasterRef.current.get(chKey) === from &&
              existing.connectionState !== 'closed' &&
              existing.connectionState !== 'failed';

            if (isRenegotiation && existing) {
              pc = existing;
            } else {
              if (existing) {
                pendingIceCandidatesRef.current.delete(existing);
                existing.close();
              }
              pc = new RTCPeerConnection(rtcConfigRef.current);
              viewerPeersRef.current.set(chKey, pc);
              viewerPeerBroadcasterRef.current.set(chKey, from);

              const assembledStream = new MediaStream();
              const publishStream = () => {
                const nextStream = new MediaStream(assembledStream.getTracks());
                setMultiviewStreams(prev => ({ ...prev, [chKey]: nextStream }));
                if (chKey === activeChannelIdRef.current) {
                  setRemoteStageStream(nextStream);
                  setStreamError(null);
                }
              };

              pc.ontrack = e => {
                const track = e.track;
                if (track && !assembledStream.getTracks().some(t => t.id === track.id)) {
                  assembledStream.addTrack(track);
                  track.onunmute = publishStream;
                }
                if (e.streams?.[0]) {
                  e.streams[0].getTracks().forEach(st => {
                    if (!assembledStream.getTracks().some(t => t.id === st.id)) {
                      assembledStream.addTrack(st);
                    }
                  });
                }
                publishStream();
              };

              pc.onicecandidate = e => {
                if (e.candidate) {
                  s.emit('ice-candidate', { to: from, candidate: e.candidate, channelId: chKey });
                }
              };

              pc.onconnectionstatechange = () => {
                if (chKey === activeChannelIdRef.current) {
                  setViewerPeerState(pc.connectionState);
                }
                if (pc.connectionState === 'failed') {
                  setStreamError('WebRTC peer connection failed — click Reconnect Feed to retry.');
                }
              };

              pc.oniceconnectionstatechange = () => {
                if (chKey === activeChannelIdRef.current) {
                  setViewerIceState(pc.iceConnectionState);
                }
              };
            }

            if (chKey === activeChannelIdRef.current) {
              setViewerPeerState(pc.connectionState);
              setViewerIceState(pc.iceConnectionState);
            }

            await pc.setRemoteDescription(description);
            await flushPendingIceCandidates(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            s.emit('answer', { to: from, description: pc.localDescription, channelId: chKey });
          } catch (err) {
            setStreamError(err instanceof Error ? err.message : 'WebRTC offer negotiation failed.');
          }
        }
      );

      s.on('answer', async ({ from, description }: { from: string; description: RTCSessionDescriptionInit }) => {
        const pc = broadcasterPeersRef.current.get(from);
        if (pc) {
          try {
            await pc.setRemoteDescription(description);
            await flushPendingIceCandidates(pc);
          } catch {
            // Ignore duplicate/stale answer
          }
        }
      });

      s.on(
        'ice-candidate',
        async ({ from, candidate, channelId }: { from: string; candidate: RTCIceCandidateInit; channelId?: string }) => {
          const chKey = channelId || activeChannelIdRef.current;
          const viewerPc =
            viewerPeerBroadcasterRef.current.get(chKey) === from
              ? viewerPeersRef.current.get(chKey)
              : undefined;
          const pc = broadcasterPeersRef.current.get(from) || viewerPc;
          if (pc && candidate) {
            await queueOrAddIceCandidate(pc, candidate);
          }
        }
      );

      // Guest Co-Host Signaling
      s.on('guest:joined', ({ channelId, guest }: { channelId: string; guest: { socketId: string } }) => {
        if (channelId === activeChannelIdRef.current && guest.socketId !== s.id) {
          s.emit('guest:watch', { channelId, guestId: guest.socketId });
        }
      });

      s.on('guest:left', ({ guestId }: { guestId: string }) => {
        closeGuestIncomingPeer(guestId);
      });

      s.on('guest:removed', () => {
        if (localGuestStreamRef.current) {
          localGuestStreamRef.current.getTracks().forEach(t => t.stop());
          localGuestStreamRef.current = null;
          setLocalGuestStream(null);
        }
        guestOutgoingPeersRef.current.forEach(p => {
          pendingIceCandidatesRef.current.delete(p);
          p.close();
        });
        guestOutgoingPeersRef.current.clear();
        setGuestJoined(false);
        notify('Removed from guest stage by host.', 'info');
      });

      s.on('guest:new-subscriber', async ({ subscriberId, channelId }: { subscriberId: string; channelId?: string }) => {
        const gStream = localGuestStreamRef.current;
        if (!gStream) return;
        try {
          const existing = guestOutgoingPeersRef.current.get(subscriberId);
          if (existing) {
            pendingIceCandidatesRef.current.delete(existing);
            existing.close();
          }
          const pc = new RTCPeerConnection(rtcConfigRef.current);
          guestOutgoingPeersRef.current.set(subscriberId, pc);
          gStream.getTracks().forEach(track => pc.addTrack(track, gStream));
          pc.onicecandidate = e => {
            if (e.candidate) s.emit('guest-ice-candidate', { to: subscriberId, candidate: e.candidate, channelId });
          };
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          s.emit('guest-offer', { to: subscriberId, description: pc.localDescription, channelId });
        } catch {
          // Ignore guest signaling interruption
        }
      });

      s.on(
        'guest-offer',
        async ({ from, description, channelId }: { from: string; description: RTCSessionDescriptionInit; channelId?: string }) => {
          try {
            const existing = guestIncomingPeersRef.current.get(from);
            if (existing) {
              pendingIceCandidatesRef.current.delete(existing);
              existing.close();
            }
            const pc = new RTCPeerConnection(rtcConfigRef.current);
            guestIncomingPeersRef.current.set(from, pc);
            const gAssembled = new MediaStream();
            pc.ontrack = e => {
              if (e.track && !gAssembled.getTracks().some(t => t.id === e.track.id)) {
                gAssembled.addTrack(e.track);
              }
              if (e.streams?.[0]) {
                e.streams[0].getTracks().forEach(st => {
                  if (!gAssembled.getTracks().some(t => t.id === st.id)) gAssembled.addTrack(st);
                });
              }
              setGuestStreams(prev => ({ ...prev, [from]: new MediaStream(gAssembled.getTracks()) }));
            };
            pc.onicecandidate = e => {
              if (e.candidate) s.emit('guest-ice-candidate', { to: from, candidate: e.candidate, channelId });
            };
            await pc.setRemoteDescription(description);
            await flushPendingIceCandidates(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            s.emit('guest-answer', { to: from, description: pc.localDescription, channelId });
          } catch {
            // Ignore malformed guest offer
          }
        }
      );

      s.on('guest-answer', async ({ from, description }: { from: string; description: RTCSessionDescriptionInit }) => {
        const pc = guestOutgoingPeersRef.current.get(from);
        if (pc) {
          try {
            await pc.setRemoteDescription(description);
            await flushPendingIceCandidates(pc);
          } catch {
            // Ignore stale guest answer
          }
        }
      });

      s.on('guest-ice-candidate', async ({ from, candidate }: { from: string; candidate: RTCIceCandidateInit }) => {
        const pc = guestOutgoingPeersRef.current.get(from) || guestIncomingPeersRef.current.get(from);
        if (pc && candidate) {
          await queueOrAddIceCandidate(pc, candidate);
        }
      });

      s.on('podcasts:added', () => fetchPodcasts());
      s.on('podcasts:updated', () => fetchPodcasts());
      s.on('podcasts:commented', () => fetchPodcasts());
      s.on('playlists:updated', () => fetchPodcasts());
    };

    setupSocket();

    return () => {
      cancelled = true;
      activeSocket?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll real WebRTC quality metrics (RTT, resolution, FPS, bitrate)
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const pc = viewerPeersRef.current.get(activeChannelIdRef.current);
      if (!pc) {
        setRttMs(null);
        setStreamResolution(null);
        setStreamFps(null);
        setStreamBitrateKbps(null);
        bytesTrackerRef.current = null;
        return;
      }
      try {
        const m = await readPeerTelemetry(pc, bytesTrackerRef.current);
        bytesTrackerRef.current = m.nextTracker;
        setRttMs(m.rttMs);
        setStreamResolution(m.resolution);
        setStreamFps(m.fps);
        setStreamBitrateKbps(m.bitrateKbps);
      } catch {
        setRttMs(null);
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, []);

  // Prune non-active multiview WebRTC peer connections when leaving the All Channels grid
  useEffect(() => {
    if (viewMode === 'viewer' && viewerSubTab === 'multiview') return;
    Array.from(viewerPeersRef.current.keys()).forEach(chId => {
      if (chId !== activeChannelId) {
        closeViewerPeerForChannel(chId);
      }
    });
  }, [viewMode, viewerSubTab, activeChannelId, closeViewerPeerForChannel]);

  const activeChannel = useMemo(
    () => channels.find(c => c.id === activeChannelId) || channels[0] || null,
    [channels, activeChannelId]
  );

  const isSelfBroadcastingActiveChannel = Boolean(
    broadcastingChannelId &&
      activeChannel?.id === broadcastingChannelId &&
      activeChannel?.isLive &&
      activeChannel.broadcasterId &&
      socketId &&
      activeChannel.broadcasterId === socketId &&
      localBroadcasterStream
  );

  const effectiveStageStream = useMemo(() => {
    if (isSelfBroadcastingActiveChannel && localBroadcasterStream) {
      return localBroadcasterStream;
    }
    return remoteStageStream || (activeChannelId ? multiviewStreams[activeChannelId] : null) || null;
  }, [isSelfBroadcastingActiveChannel, localBroadcasterStream, remoteStageStream, multiviewStreams, activeChannelId]);

  const streamDiagnostics: StreamDiagnostics = useMemo(() => {
    const activeStream = effectiveStageStream;
    return {
      viewerPeerState: isSelfBroadcastingActiveChannel ? 'connected' : viewerPeerState,
      viewerIceState: isSelfBroadcastingActiveChannel ? 'connected' : viewerIceState,
      broadcasterPeerCount,
      remoteVideoTracks: activeStream?.getVideoTracks().length || 0,
      remoteAudioTracks: activeStream?.getAudioTracks().length || 0,
      localVideoTracks: localBroadcasterStream?.getVideoTracks().length || 0,
      localAudioTracks: localBroadcasterStream?.getAudioTracks().length || 0,
      sourceKind: captureKindLabel,
      resolution: streamResolution,
      fps: streamFps,
      bitrateKbps: streamBitrateKbps,
      lastError: streamError,
    };
  }, [
    effectiveStageStream,
    isSelfBroadcastingActiveChannel,
    viewerPeerState,
    viewerIceState,
    broadcasterPeerCount,
    localBroadcasterStream,
    captureKindLabel,
    streamResolution,
    streamFps,
    streamBitrateKbps,
    streamError,
  ]);

  const openAuthModal = useCallback(
    (tab: 'login' | 'register' | 'profile' = 'login', reason: string | null = null) => {
      setAuthModalTab(tab);
      setAuthReason(reason);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthReason(null);
  }, []);

  const setRole = useCallback(
    (role: AppViewMode) => {
      if ((role === 'broadcaster' || role === 'admin') && !hasCreatorProfile) {
        openAuthModal('login', 'Log in and complete your creator profile to access Broadcaster and Admin channels.');
        return;
      }
      setViewModeState(role);
      socketRef.current?.emit('set-role', { role });
      if (role === 'admin' && (authTokenRef.current || authUserRef.current)) {
        fetch('/api/analytics/platform-stats', { credentials: 'include', headers: actorHeaders() })
          .then(r => (r.ok ? readJsonSafe<PlatformStats>(r) : null))
          .then(d => d && setPlatformStats(d))
          .catch(() => {});
        fetch('/api/broadcast/sessions', { credentials: 'include', headers: actorHeaders() })
          .then(r => (r.ok ? readJsonSafe<BroadcastSession[]>(r) : null))
          .then(d => Array.isArray(d) && setSessions(d))
          .catch(() => {});
      }
    },
    [hasCreatorProfile, openAuthModal, actorHeaders]
  );

  const loginWithGoogle = useCallback(
    async (rememberMe = true) => {
      interactiveLoginInFlightRef.current = true;
      try {
        await setPersistence(
          auth,
          rememberMe ? browserLocalPersistence : browserSessionPersistence
        );
        const cred = await signInWithPopup(auth, googleProvider);
        firebaseUserRef.current = cred.user;
        const idToken = await cred.user.getIdToken();
        const { user, loginHistory: history } = await syncFirebaseLoginAndProfile(cred.user, {
          rememberMe,
          recordLoginEvent: true,
        });

        setAuthToken(idToken);
        setAuthUser(user);
        setLoginHistory(history);
        await syncBackendSession(idToken, user);
        refreshIceConfig(idToken);
        socketRef.current?.emit('auth:authenticate', { token: idToken });

        if (!user.profileCompleted) {
          setAuthModalTab('profile');
          setAuthReason('Complete your display name to unlock creator tools.');
        } else {
          setAuthModalOpen(false);
          notify(`Signed in as ${user.displayName}. Login & profile saved in database.`, 'success');
        }
        fetchPodcasts();
        return true;
      } catch (err: any) {
        const code = err?.code || '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          notify('Sign-in popup closed before completion.', 'info');
          return false;
        }
        if (code === 'auth/popup-blocked') {
          notify('Popup blocked by browser. Please allow popups for Google Sign-In.', 'error');
          return false;
        }
        notify(formatUserError(err, 'Unable to complete sign-in.'), 'error');
        return false;
      } finally {
        interactiveLoginInFlightRef.current = false;
      }
    },
    [notify, fetchPodcasts, refreshIceConfig, syncBackendSession]
  );

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload) => {
      const fbUser = firebaseUserRef.current || auth.currentUser;
      if (!fbUser) {
        notify('Please sign in first.', 'error');
        return false;
      }
      try {
        const updatedUser = await saveCreatorProfileToFirestore(fbUser, payload);
        const idToken = await fbUser.getIdToken();
        setAuthToken(idToken);
        setAuthUser(updatedUser);
        await syncBackendSession(idToken, updatedUser);
        socketRef.current?.emit('auth:authenticate', { token: idToken });
        setAuthModalOpen(false);
        notify('Creator profile saved to database.', 'success');
        fetchPodcasts();
        return true;
      } catch (err: any) {
        notify(formatUserError(err, 'Unable to save profile right now.'), 'error');
        return false;
      }
    },
    [notify, fetchPodcasts, syncBackendSession]
  );

  const logoutAccount = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // Continue clearing local/server session even if signOut rejects
    }
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: actorHeaders(),
    }).catch(() => {});

    broadcasterPeersRef.current.forEach(p => {
      pendingIceCandidatesRef.current.delete(p);
      p.close();
    });
    broadcasterPeersRef.current.clear();
    setBroadcasterPeerCount(0);
    if (canvasCleanupRef.current) {
      canvasCleanupRef.current();
      canvasCleanupRef.current = null;
    }
    if (localBroadcasterStreamRef.current) {
      localBroadcasterStreamRef.current.getTracks().forEach(t => t.stop());
      localBroadcasterStreamRef.current = null;
    }
    cameraTrackRef.current = null;
    setLocalBroadcasterStream(null);
    setIsPreviewingCamera(false);
    setBroadcasterScreenSharing(false);
    setCaptureKindLabel('idle');
    broadcastingChannelIdRef.current = null;
    setBroadcastingChannelId(null);

    firebaseUserRef.current = null;
    setAuthToken(null);
    setAuthUser(null);
    setLoginHistory([]);
    setViewModeState('viewer');
    setIsBroadcasting(false);
    refreshIceConfig(null);
    socketRef.current?.emit('auth:logout');
    notify('Signed out to Listener mode.', 'info');
    fetchPodcasts();
  }, [notify, fetchPodcasts, actorHeaders, refreshIceConfig]);



  const openUserProfile = useCallback(
    async (profileId: string, fallback?: Partial<PublicUserProfile>) => {
      if (!profileId || profileId === 'system') return;
      const isBotProfile = profileId.startsWith('bot:');
      setProfileModalOpen(true);
      setProfileModalLoading(true);
      if (fallback) {
        setInspectedProfile({
          id: profileId,
          displayName: fallback.displayName || 'Participant',
          role: fallback.role || 'viewer',
          isRegistered: Boolean(fallback.isRegistered || isBotProfile),
          tagline: fallback.tagline || 'Superstar Broadcast Hub Participant',
          bio: fallback.bio || 'Active member in the room.',
          favoriteTopic: fallback.favoriteTopic || '#Podcasts',
          avatarColor: fallback.avatarColor || '#6366f1',
          links: fallback.links || {},
          createdAt: fallback.createdAt || new Date().toISOString(),
          activeChannelId: fallback.activeChannelId,
          activeChannelName: fallback.activeChannelName,
          isBot: isBotProfile || fallback.isBot,
          botRole: fallback.botRole,
        });
      }
      try {
        const [dbProfile, apiRes] = await Promise.all([
          isBotProfile ? Promise.resolve(null) : fetchPublicProfileFromFirestore(profileId).catch(() => null),
          fetch(`/api/users/${encodeURIComponent(profileId)}/profile`, {
            credentials: 'include',
          })
            .then(r => (r.ok ? readJsonSafe<{ profile?: PublicUserProfile }>(r) : null))
            .catch(() => null),
        ]);
        const liveProfile = apiRes?.profile as PublicUserProfile | undefined;
        if (dbProfile) {
          setInspectedProfile({
            ...dbProfile,
            role: liveProfile?.role || dbProfile.role,
            activeChannelId: liveProfile?.activeChannelId,
            activeChannelName: liveProfile?.activeChannelName,
          });
        } else if (liveProfile) {
          setInspectedProfile(liveProfile);
        }
      } catch {
        // Fallback stays shown
      } finally {
        setProfileModalLoading(false);
      }
    },
    []
  );

  const closeUserProfile = useCallback(() => {
    setProfileModalOpen(false);
    setInspectedProfile(null);
  }, []);

  const openInviteModal = useCallback((channelId?: string | null) => {
    setInviteModalChannelId(channelId || activeChannelIdRef.current || 'main-stage');
    setInviteModalOpen(true);
  }, []);

  const closeInviteModal = useCallback(() => {
    setInviteModalOpen(false);
  }, []);

  const dismissInviteArrival = useCallback(() => {
    setInviteArrival(null);
  }, []);

  const joinChannel = useCallback((channelId: string) => {
    setActiveChannelId(channelId);
    setStreamError(null);
    setRemoteStageStream(multiviewStreamsRef.current[channelId] || null);
    socketRef.current?.emit('channel:join', { channelId });
  }, []);

  // Stable callback using channelsRef so MultiviewGrid tiles do not spam watch-stream
  const subscribeChannelMedia = useCallback(
    (channelId: string) => {
      const target = channelsRef.current.find(c => c.id === channelId);
      if (target && socketRef.current) {
        requestChannelStream(socketRef.current, target);
      }
    },
    [requestChannelStream]
  );

  const reconnectViewerStream = useCallback(() => {
    const ch = channelsRef.current.find(c => c.id === activeChannelIdRef.current);
    const s = socketRef.current;
    if (!ch || !s) return;
    if (!ch.isLive || !ch.broadcasterId) {
      notify('Channel is currently in standby (no active live broadcaster).', 'info');
      return;
    }
    if (ch.broadcasterId === s.id) {
      notify('You are currently broadcasting this channel locally.', 'info');
      return;
    }
    requestChannelStream(s, ch, true);
    notify('Reconnecting live WebRTC video & audio feed...', 'info');
  }, [requestChannelStream, notify]);

  const createDynamicChannel = useCallback(
    (name: string, topic: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in with a profile to create new channels.');
        return;
      }
      socketRef.current?.emit('channel:create', { name, topic, hostName: authUserRef.current?.displayName });
    },
    [hasCreatorProfile, openAuthModal]
  );

  const deleteDynamicChannel = useCallback(
    (channelId: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in to manage dynamic channels.');
        return;
      }
      socketRef.current?.emit('channel:delete', { channelId });
    },
    [hasCreatorProfile, openAuthModal]
  );

  const releaseLocalBroadcasterMedia = useCallback(() => {
    if (canvasCleanupRef.current) {
      canvasCleanupRef.current();
      canvasCleanupRef.current = null;
    }
    if (localBroadcasterStreamRef.current) {
      localBroadcasterStreamRef.current.getTracks().forEach(t => t.stop());
      localBroadcasterStreamRef.current = null;
    }
    cameraTrackRef.current = null;
    setLocalBroadcasterStream(null);
    setIsPreviewingCamera(false);
    setBroadcasterScreenSharing(false);
    setCaptureKindLabel('idle');
  }, []);

  const handleScreenShareEnded = useCallback(() => {
    if (captureKindRef.current !== 'screen-share' || !localBroadcasterStreamRef.current) return;
    notify('Screen share stopped — switching back to camera/studio feed.', 'info');
    applyCaptureSourceChangeRef.current?.('camera').catch(() => {});
  }, [notify]);

  const previewBroadcasterCamera = useCallback(
    async (labelName = 'Studio Preview', labelHost = authUserRef.current?.displayName || 'Creator') => {
      if (isBroadcasting) return;
      releaseLocalBroadcasterMedia();
      const acquired = await acquireStudioBroadcastStream({
        sourceMode: streamSourceMode,
        videoDeviceId: selectedVideoDeviceId,
        audioDeviceId: selectedAudioDeviceId,
        labelName,
        labelHost,
        onFallbackNotice: msg => notify(msg, 'info'),
        onScreenTrackEnded: handleScreenShareEnded,
      });
      await refreshMediaDevices();
      canvasCleanupRef.current = acquired.cleanupCanvas;
      localBroadcasterStreamRef.current = acquired.stream;
      cameraTrackRef.current = acquired.stream.getVideoTracks()[0] || null;
      captureKindRef.current = acquired.kind;
      setLocalBroadcasterStream(acquired.stream);
      setIsPreviewingCamera(true);
      setBroadcasterScreenSharing(acquired.kind === 'screen-share');
      setCaptureKindLabel(acquired.kind);
    },
    [
      isBroadcasting,
      releaseLocalBroadcasterMedia,
      streamSourceMode,
      selectedVideoDeviceId,
      selectedAudioDeviceId,
      notify,
      refreshMediaDevices,
      handleScreenShareEnded,
    ]
  );

  const stopBroadcasterPreview = useCallback(() => {
    if (isBroadcasting) return;
    releaseLocalBroadcasterMedia();
  }, [isBroadcasting, releaseLocalBroadcasterMedia]);

  const replaceLiveStreamTracks = useCallback(async (nextStream: MediaStream, nextKind: string) => {
    const prevStream = localBroadcasterStreamRef.current;
    localBroadcasterStreamRef.current = nextStream;
    cameraTrackRef.current = nextStream.getVideoTracks()[0] || null;
    captureKindRef.current = nextKind;
    setLocalBroadcasterStream(nextStream);
    setCaptureKindLabel(nextKind);
    setBroadcasterScreenSharing(nextKind === 'screen-share');

    const nextVideoTrack = nextStream.getVideoTracks()[0] || null;
    const nextAudioTrack = nextStream.getAudioTracks()[0] || null;
    const targetChannelId = broadcastingChannelIdRef.current || activeChannelIdRef.current;

    for (const [viewerId, pc] of broadcasterPeersRef.current.entries()) {
      let needsOffer = false;
      if (nextVideoTrack) {
        const vSender = pc.getSenders().find(s => s.track?.kind === 'video');
        if (vSender) {
          await vSender.replaceTrack(nextVideoTrack);
        } else {
          pc.addTrack(nextVideoTrack, nextStream);
          needsOffer = true;
        }
      }
      if (nextAudioTrack) {
        const aSender = pc.getSenders().find(s => s.track?.kind === 'audio');
        if (aSender) {
          await aSender.replaceTrack(nextAudioTrack);
        } else {
          pc.addTrack(nextAudioTrack, nextStream);
          needsOffer = true;
        }
      }
      if (needsOffer) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current?.emit('offer', {
            to: viewerId,
            description: pc.localDescription,
            channelId: targetChannelId,
          });
        } catch {
          // Ignore renegotiation error
        }
      }
    }

    if (prevStream && prevStream !== nextStream) {
      prevStream.getTracks().forEach(t => {
        if (t !== nextVideoTrack && t !== nextAudioTrack) t.stop();
      });
    }
  }, []);

  // Hot-swap capture source or camera/mic devices even while live or previewing
  const applyCaptureSourceChange = useCallback(
    async (nextMode: StreamSourceMode, nextVideoId?: string, nextAudioId?: string) => {
      setStreamSourceMode(nextMode);
      const vidId = nextVideoId ?? selectedVideoDeviceId;
      const audId = nextAudioId ?? selectedAudioDeviceId;
      if (nextVideoId !== undefined) setSelectedVideoDeviceId(nextVideoId);
      if (nextAudioId !== undefined) setSelectedAudioDeviceId(nextAudioId);

      if (!isBroadcasting && !isPreviewingCamera) return;

      const ch = channelsRef.current.find(
        c => c.id === (broadcastingChannelIdRef.current || activeChannelIdRef.current)
      );
      const acquired = await acquireStudioBroadcastStream({
        sourceMode: nextMode,
        videoDeviceId: vidId,
        audioDeviceId: audId,
        labelName: ch?.name || 'Live Channel',
        labelHost: authUserRef.current?.displayName || 'Creator',
        onFallbackNotice: msg => notify(msg, 'info'),
        onScreenTrackEnded: handleScreenShareEnded,
      });
      if (canvasCleanupRef.current) canvasCleanupRef.current();
      canvasCleanupRef.current = acquired.cleanupCanvas;
      await replaceLiveStreamTracks(acquired.stream, acquired.kind);
    },
    [
      selectedVideoDeviceId,
      selectedAudioDeviceId,
      isBroadcasting,
      isPreviewingCamera,
      notify,
      replaceLiveStreamTracks,
      handleScreenShareEnded,
    ]
  );

  useEffect(() => {
    applyCaptureSourceChangeRef.current = applyCaptureSourceChange;
  }, [applyCaptureSourceChange]);

  const uploadStudioMedia = useCallback(
    async (blob: Blob, mimeType?: string): Promise<string | null> => {
      try {
        const headers: Record<string, string> = {
          'Content-Type': mimeType || blob.type || 'audio/webm',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (authTokenRef.current) {
          headers.Authorization = `Bearer ${authTokenRef.current}`;
        }
        const res = await fetch('/api/media/upload', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: blob,
        });
        if (!res.ok) return null;
        const data = await readJsonSafe<{ url?: string }>(res);
        return data?.url || null;
      } catch {
        return null;
      }
    },
    []
  );

  const toggleRecording = useCallback(async () => {
    if (!hasCreatorProfile) {
      openAuthModal('login', 'Sign in with a creator profile to record broadcasts.');
      return;
    }
    if (!isRecording) {
      const stream = localBroadcasterStreamRef.current;
      if (!stream) {
        notify('Start previewing or go live before recording.', 'error');
        return;
      }
      if (typeof MediaRecorder === 'undefined') {
        notify('MediaRecorder is not supported in this browser.', 'error');
        return;
      }
      try {
        const preferredTypes = [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
          'audio/webm',
        ];
        const mimeType = preferredTypes.find(t => MediaRecorder.isTypeSupported(t)) || '';
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        recordedChunksRef.current = [];
        recordingStartedAtRef.current = Date.now();
        recorder.ondataavailable = e => {
          if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
        setIsRecording(true);
        notify('Live recording started (MediaRecorder active).', 'success');
      } catch {
        notify('Unable to start browser MediaRecorder on current tracks.', 'error');
      }
      return;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder) {
      setIsRecording(false);
      return;
    }

    const stoppedBlob = await new Promise<Blob>(resolve => {
      recorder.onstop = () => {
        resolve(new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'video/webm' }));
      };
      recorder.stop();
    });
    mediaRecorderRef.current = null;
    setIsRecording(false);

    if (stoppedBlob.size === 0) {
      notify('Recording stopped with empty buffer.', 'info');
      return;
    }

    const durationSeconds = Math.max(
      5,
      Math.round((Date.now() - recordingStartedAtRef.current) / 1000)
    );
    if (lastRecordingUrlRef.current?.startsWith('blob:')) {
      URL.revokeObjectURL(lastRecordingUrlRef.current);
    }
    const localObjectUrl = URL.createObjectURL(stoppedBlob);
    lastRecordingUrlRef.current = localObjectUrl;
    setLastRecordingUrl(localObjectUrl);

    const uploadedUrl = await uploadStudioMedia(stoppedBlob, stoppedBlob.type || 'video/webm');
    if (uploadedUrl) {
      const ch = channelsRef.current.find(
        c => c.id === (broadcastingChannelIdRef.current || activeChannelIdRef.current)
      );
      const validTopic: PodcastEpisode['topic'] =
        ch?.topic === '#TechTalks' || ch?.topic === '#LiveMusic' || ch?.topic === '#Gaming'
          ? ch.topic
          : '#Podcasts';
      const title = `${ch?.name || 'Live Channel'} Recording (${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })})`;

      await fetch('/api/podcasts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...actorHeaders() },
        body: JSON.stringify({
          title,
          showName: ch?.name || 'Live Channel Archive',
          guest: 'Live Audience',
          topic: validTopic,
          durationSeconds,
          summary: `Captured directly from live stream on ${ch?.name || 'Main Channel'}.`,
          audioUrl: uploadedUrl,
        }),
      })
        .then(r => (r.ok ? fetchPodcasts() : null))
        .catch(() => {});

      notify('Recording uploaded & saved to Podcast Catalog.', 'success');
    } else {
      notify('Recording saved locally — click Download Recording to save file.', 'info');
    }
  }, [hasCreatorProfile, openAuthModal, isRecording, notify, uploadStudioMedia, actorHeaders, fetchPodcasts]);

  const startLiveBroadcast = useCallback(
    async (channelId: string, name: string, topic: string, hostName: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in and complete your profile to go live.');
        return;
      }
      try {
        setStreamError(null);
        let stream = localBroadcasterStreamRef.current;
        let kind = captureKindLabel;
        if (!stream || stream.getTracks().every(t => t.readyState === 'ended')) {
          const acquired = await acquireStudioBroadcastStream({
            sourceMode: streamSourceMode,
            videoDeviceId: selectedVideoDeviceId,
            audioDeviceId: selectedAudioDeviceId,
            labelName: name || 'Live Stage',
            labelHost: hostName || authUserRef.current?.displayName || 'Creator',
            onFallbackNotice: msg => notify(msg, 'info'),
            onScreenTrackEnded: handleScreenShareEnded,
          });
          await refreshMediaDevices();
          canvasCleanupRef.current = acquired.cleanupCanvas;
          stream = acquired.stream;
          kind = acquired.kind;
        }

        localBroadcasterStreamRef.current = stream;
        cameraTrackRef.current = stream.getVideoTracks()[0] || null;
        captureKindRef.current = kind;
        broadcastingChannelIdRef.current = channelId;
        setBroadcastingChannelId(channelId);
        setLocalBroadcasterStream(stream);
        setCaptureKindLabel(kind);
        setIsPreviewingCamera(false);
        setBroadcasterMicMuted(false);
        setBroadcasterScreenSharing(kind === 'screen-share');
        setIsBroadcasting(true);
        socketRef.current?.emit('start-stream', {
          channelId,
          channelName: name,
          topic,
          hostName: hostName || authUserRef.current?.displayName,
        });
        notify(`Live stream started on ${name || 'channel'}.`, 'success');
      } catch {
        notify('Could not access camera or microphone for broadcast.', 'error');
      }
    },
    [
      hasCreatorProfile,
      openAuthModal,
      captureKindLabel,
      streamSourceMode,
      selectedVideoDeviceId,
      selectedAudioDeviceId,
      notify,
      refreshMediaDevices,
      handleScreenShareEnded,
    ]
  );

  const stopLiveBroadcast = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      toggleRecording().catch(() => {});
    }
    const chId = broadcastingChannelIdRef.current || activeChannelIdRef.current || 'main-stage';
    socketRef.current?.emit('stop-stream', { channelId: chId });
    broadcasterPeersRef.current.forEach(p => {
      pendingIceCandidatesRef.current.delete(p);
      p.close();
    });
    broadcasterPeersRef.current.clear();
    setBroadcasterPeerCount(0);
    captureKindRef.current = 'idle';
    releaseLocalBroadcasterMedia();
    broadcastingChannelIdRef.current = null;
    setBroadcastingChannelId(null);
    setIsBroadcasting(false);
    setIsRecording(false);
    notify('Broadcast ended.', 'info');
  }, [releaseLocalBroadcasterMedia, notify, toggleRecording]);

  const toggleBroadcasterMic = useCallback(() => {
    const stream = localBroadcasterStreamRef.current;
    if (!stream) return;
    const nextMuted = !broadcasterMicMuted;
    stream.getAudioTracks().forEach(t => {
      t.enabled = !nextMuted;
    });
    setBroadcasterMicMuted(nextMuted);
    const targetId = broadcastingChannelIdRef.current || activeChannel?.id;
    const targetCh = channelsRef.current.find(c => c.id === targetId);
    if (targetId) {
      socketRef.current?.emit('channel:update-settings', {
        channelId: targetId,
        audioChannels: {
          hostMic: targetCh?.audioChannels?.hostMic ?? 80,
          micMuted: nextMuted,
        },
      });
    }
  }, [broadcasterMicMuted, activeChannel?.id]);

  const toggleScreenShare = useCallback(async () => {
    if (!localBroadcasterStreamRef.current) return;
    if (!broadcasterScreenSharing) {
      await applyCaptureSourceChange('screen');
    } else {
      await applyCaptureSourceChange('camera');
    }
  }, [broadcasterScreenSharing, applyCaptureSourceChange]);

  const updateChannelSettings = useCallback((channelId: string, settings: Record<string, unknown>) => {
    socketRef.current?.emit('channel:update-settings', { channelId, ...settings });
  }, []);

  const sendChatMessage = useCallback(
    (text: string, replyTo?: { username: string; text: string } | null) => {
      const clean = text.trim();
      if (!clean) return;
      socketRef.current?.emit('sendMessage', {
        text: clean,
        channelId: activeChannelIdRef.current,
        senderRole: viewMode === 'broadcaster' ? 'broadcaster' : 'viewer',
        replyTo: replyTo || null,
      });
    },
    [viewMode]
  );

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      socketRef.current?.emit('chat:typing', {
        channelId: activeChannelIdRef.current,
        isTyping,
        senderRole: viewMode === 'broadcaster' ? 'broadcaster' : 'viewer',
      });
    },
    [viewMode]
  );

  const pinMessage = useCallback((messageId: string | null) => {
    socketRef.current?.emit('chat:pin', {
      channelId: activeChannelIdRef.current,
      messageId,
    });
  }, []);

  const sendReaction = useCallback((emoji: string) => {
    socketRef.current?.emit('sendEmoji', {
      emoji,
      channelId: activeChannelIdRef.current,
    });
  }, []);

  const createPoll = useCallback((question: string, options: string[]) => {
    socketRef.current?.emit('createPoll', {
      question,
      options,
      channelId: activeChannelIdRef.current,
    });
  }, []);

  const submitVote = useCallback((optionIndex: number) => {
    socketRef.current?.emit('submitVote', {
      optionIndex,
      channelId: activeChannelIdRef.current,
    });
  }, []);

  const closePoll = useCallback(() => {
    socketRef.current?.emit('closePoll', {
      channelId: activeChannelIdRef.current,
    });
  }, []);

  const dismissClosedPoll = useCallback(() => {
    setLastClosedPoll(null);
  }, []);

  const submitQAQuestion = useCallback(
    (text: string, anonymous = false): boolean => {
      const clean = text.replace(/\s+/g, ' ').trim();
      if (clean.length < 5) {
        notify('Please enter a question with at least 5 characters.', 'error');
        return false;
      }
      if (!socketRef.current?.connected) {
        notify('Connecting to live server — please try again in a moment.', 'error');
        return false;
      }
      const clientId = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      socketRef.current.emit('qa:submit', {
        text: clean.slice(0, 280),
        anonymous: Boolean(anonymous),
        channelId: activeChannelIdRef.current,
        clientId,
      });
      return true;
    },
    [notify]
  );

  const toggleQAUpvote = useCallback((questionId: string) => {
    if (!questionId || !socketRef.current?.connected) return;
    socketRef.current.emit('qa:upvote', {
      questionId,
      channelId: activeChannelIdRef.current,
    });
  }, []);

  const moderateQAQuestion = useCallback((questionId: string, action: QAModerationAction) => {
    if (!questionId || !socketRef.current?.connected) return;
    socketRef.current.emit('qa:moderate', {
      questionId,
      action,
      channelId: activeChannelIdRef.current,
    });
  }, []);

  const joinAsGuest = useCallback(
    async (mode: 'video' | 'audio') => {
      if (!socketRef.current?.connected) {
        notify('Connecting to live studio server — please try again in a moment.', 'error');
        return;
      }
      try {
        let gStream: MediaStream;
        try {
          gStream = await navigator.mediaDevices.getUserMedia(
            mode === 'video' ? { video: true, audio: true } : { audio: true }
          );
        } catch {
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 360;
          gStream = canvas.captureStream(10);
          notify('Hardware mic/camera unavailable — joined Guest stage in standby mode.', 'info');
        }
        localGuestStreamRef.current = gStream;
        setLocalGuestStream(gStream);
        setGuestMode(mode);
        setGuestMuted(false);
        setGuestJoined(true);
        socketRef.current.emit('guest:join', {
          channelId: activeChannelIdRef.current,
          mode,
        });
      } catch {
        notify('Unable to join guest stage.', 'error');
      }
    },
    [notify]
  );

  const leaveGuestMode = useCallback(() => {
    if (localGuestStreamRef.current) {
      localGuestStreamRef.current.getTracks().forEach(t => t.stop());
      localGuestStreamRef.current = null;
      setLocalGuestStream(null);
    }
    guestOutgoingPeersRef.current.forEach(p => {
      pendingIceCandidatesRef.current.delete(p);
      p.close();
    });
    guestOutgoingPeersRef.current.clear();
    setGuestJoined(false);
    socketRef.current?.emit('guest:leave', { channelId: activeChannelIdRef.current });
  }, []);

  const toggleGuestMute = useCallback(() => {
    const next = !guestMuted;
    if (localGuestStreamRef.current) {
      localGuestStreamRef.current.getAudioTracks().forEach(t => {
        t.enabled = !next;
      });
    }
    setGuestMuted(next);
    socketRef.current?.emit('guest:toggle-mute', {
      channelId: activeChannelIdRef.current,
      muted: next,
    });
  }, [guestMuted]);

  const removeGuestAsHost = useCallback((guestId: string) => {
    socketRef.current?.emit('guest:leave', {
      channelId: activeChannelIdRef.current,
      targetGuestId: guestId,
    });
  }, []);

  const refreshAdminData = useCallback(async () => {
    if (!authTokenRef.current && !authUserRef.current) return;
    try {
      const [statsRes, sessRes] = await Promise.all([
        fetch('/api/analytics/platform-stats', { credentials: 'include', headers: actorHeaders() }),
        fetch('/api/broadcast/sessions', { credentials: 'include', headers: actorHeaders() }),
      ]);
      if (statsRes.ok) {
        const stats = await readJsonSafe<PlatformStats>(statsRes);
        if (stats) setPlatformStats(stats);
      }
      if (sessRes.ok) {
        const s = await readJsonSafe<BroadcastSession[]>(sessRes);
        if (Array.isArray(s)) setSessions(s);
      }
    } catch {
      // Ignore refresh failure
    }
  }, [actorHeaders]);

  const performAdminAction = useCallback((action: 'kick' | 'promote', targetId: string) => {
    socketRef.current?.emit('adminAction', { action, targetId });
  }, []);

  const dismissUxTip = useCallback(() => {
    setActiveUxTip(null);
  }, []);

  const reportUxFriction = useCallback(
    (payload: {
      screen: string;
      intent: string;
      dropOffStep: string;
      resolution?: string;
      triggerType: UXFrictionEvent['triggerType'];
    }) => {
      socketRef.current?.emit('ui:friction', {
        channelId: activeChannelIdRef.current,
        ...payload,
      });
    },
    []
  );

  const refreshBotDashboard = useCallback(async () => {
    if (!authTokenRef.current && !authUserRef.current) return;
    try {
      const res = await fetch('/api/bots/dashboard', {
        credentials: 'include',
        headers: actorHeaders(),
      });
      if (res.ok) {
        const snap = await readJsonSafe<BotDashboardSnapshot>(res);
        if (snap?.settings) setBotDashboard(snap);
      }
    } catch {
      // Ignore refresh failure
    }
  }, [actorHeaders]);

  // Real HTML5 Podcast Playback
  const selectEpisode = useCallback((ep: PodcastEpisode & { likedByMe?: boolean }) => {
    setSelectedEpisodeId(ep.id);
    setPodcastPositionSec(0);
    setPodcastDurationOverrideSec(null);
  }, []);

  const togglePodcastPlayback = useCallback(
    async (episode?: PodcastEpisode & { likedByMe?: boolean }) => {
      const target = episode || selectedEpisode;
      if (!target) return;
      const player = getAudioPlayer();

      if (episode && episode.id !== selectedEpisodeId) {
        setSelectedEpisodeId(episode.id);
        setPodcastPositionSec(0);
        setPodcastDurationOverrideSec(null);
        if (!episode.audioUrl) {
          setIsPodcastPlaying(false);
          player.stop();
          notify('This episode has show notes only (no audio file attached yet).', 'info');
          return;
        }
        setExternalPlayingMeta(null);
        setActivePlayingAudioUrl(episode.audioUrl);
        const started = await player.play(episode.audioUrl, podcastVolume, 0);
        setIsPodcastPlaying(started);
        if (!started) {
          setActivePlayingAudioUrl(null);
        } else {
          fetch(`/api/podcasts/${encodeURIComponent(episode.id)}/play`, {
            method: 'POST',
            credentials: 'include',
          }).catch(() => {});
        }
        return;
      }

      if (isPodcastPlaying && activePlayingAudioUrl === target.audioUrl) {
        setIsPodcastPlaying(false);
        player.pause();
      } else {
        if (!target.audioUrl) {
          notify('Attach or record an audio track to play this episode.', 'info');
          return;
        }
        setExternalPlayingMeta(null);
        setActivePlayingAudioUrl(target.audioUrl);
        const started = await player.play(target.audioUrl, podcastVolume, podcastPositionSec);
        setIsPodcastPlaying(started);
        if (!started) {
          setActivePlayingAudioUrl(null);
        } else {
          fetch(`/api/podcasts/${encodeURIComponent(target.id)}/play`, {
            method: 'POST',
            credentials: 'include',
          }).catch(() => {});
        }
      }
    },
    [
      selectedEpisode,
      selectedEpisodeId,
      isPodcastPlaying,
      activePlayingAudioUrl,
      podcastVolume,
      podcastPositionSec,
      getAudioPlayer,
      notify,
    ]
  );

  const seekPodcast = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.floor(sec));
      setPodcastPositionSec(clamped);
      getAudioPlayer().seek(clamped);
    },
    [getAudioPlayer]
  );

  const toggleLikeEpisode = useCallback(
    async (episodeId: string) => {
      try {
        const res = await fetch(`/api/podcasts/${encodeURIComponent(episodeId)}/like`, {
          method: 'POST',
          credentials: 'include',
          headers: actorHeaders(),
        });
        if (res.ok) await fetchPodcasts();
      } catch {
        notify('Could not update like right now.', 'error');
      }
    },
    [actorHeaders, fetchPodcasts, notify]
  );

  const addEpisodeComment = useCallback(
    async (episodeId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return false;
      try {
        const res = await fetch(`/api/podcasts/${encodeURIComponent(episodeId)}/comments`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({ text: clean }),
        });
        const data = await readJsonSafe<{ error?: string }>(res);
        if (!res.ok) {
          notify(data?.error || 'Could not post comment.', 'error');
          return false;
        }
        await fetchPodcasts();
        notify('Comment posted.', 'success');
        return true;
      } catch {
        notify('Unable to submit comment.', 'error');
        return false;
      }
    },
    [actorHeaders, fetchPodcasts, notify]
  );

  const createPlaylist = useCallback(
    async (name: string, initialEpisodeId?: string) => {
      try {
        const res = await fetch('/api/playlists', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({ name, episodeId: initialEpisodeId }),
        });
        const data = await readJsonSafe<{ error?: string; playlist?: PodcastPlaylist }>(res);
        if (!res.ok) {
          notify(data?.error || 'Could not create playlist.', 'error');
          return false;
        }
        await fetchPodcasts();
        notify(`Saved playlist "${data?.playlist?.name || name}" created.`, 'success');
        return true;
      } catch {
        notify('Unable to create playlist.', 'error');
        return false;
      }
    },
    [actorHeaders, fetchPodcasts, notify]
  );

  const toggleEpisodeInPlaylist = useCallback(
    async (playlistId: string, episodeId: string) => {
      try {
        const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}/episodes`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({ episodeId }),
        });
        const data = await readJsonSafe<{ error?: string; saved?: boolean }>(res);
        if (!res.ok) {
          notify(data?.error || 'Could not update playlist.', 'error');
          return;
        }
        await fetchPodcasts();
        notify(data?.saved ? 'Saved episode to playlist.' : 'Removed episode from playlist.', 'info');
      } catch {
        notify('Playlist update failed.', 'error');
      }
    },
    [actorHeaders, fetchPodcasts, notify]
  );

  const deletePlaylist = useCallback(
    async (playlistId: string) => {
      try {
        const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: actorHeaders(),
        });
        if (!res.ok) {
          notify('Could not delete playlist.', 'error');
          return;
        }
        if (activePlaylistId === playlistId) setActivePlaylistId('all');
        await fetchPodcasts();
        notify('Playlist deleted.', 'info');
      } catch {
        notify('Playlist deletion failed.', 'error');
      }
    },
    [actorHeaders, activePlaylistId, fetchPodcasts, notify]
  );

  const publishPodcastEpisode = useCallback(
    async (payload: AddPodcastPayload) => {
      if (!authTokenRef.current && !authUserRef.current) {
        openAuthModal('login', 'Sign in with your profile to publish new podcast episodes.');
        return false;
      }
      try {
        const res = await fetch('/api/podcasts', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify(payload),
        });
        const data = await readJsonSafe<{ error?: string; episode?: PodcastEpisode }>(res);
        if (!res.ok) {
          notify(data?.error || 'Could not publish episode.', 'error');
          return false;
        }
        setAddPodcastModalOpen(false);
        await fetchPodcasts();
        if (data?.episode?.id) setSelectedEpisodeId(data.episode.id);
        notify(`Published "${data?.episode?.title || payload.title}".`, 'success');
        return true;
      } catch {
        notify('Unable to publish episode right now.', 'error');
        return false;
      }
    },
    [openAuthModal, actorHeaders, fetchPodcasts, notify]
  );

  const importPodcastRssFeed = useCallback(
    async (feedUrl: string, topic: PodcastEpisode['topic']) => {
      if (!authTokenRef.current && !authUserRef.current) {
        openAuthModal('login', 'Sign in with a creator profile to import RSS podcast feeds.');
        return false;
      }
      try {
        const res = await fetch('/api/podcasts/import-rss', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({ feedUrl, topic }),
        });
        const data = await readJsonSafe<{
          error?: string;
          episodes?: PodcastEpisode[];
          importedCount?: number;
        }>(res);
        if (!res.ok) {
          notify(data?.error || 'Could not import RSS feed.', 'error');
          return false;
        }
        await fetchPodcasts();
        if (data?.episodes?.[0]?.id) setSelectedEpisodeId(data.episodes[0].id);
        notify(`Imported ${data?.importedCount ?? 0} real episode(s) from RSS feed.`, 'success');
        return true;
      } catch {
        notify('Failed to import RSS feed.', 'error');
        return false;
      }
    },
    [openAuthModal, actorHeaders, fetchPodcasts, notify]
  );

  const cuePodcastToChannel = useCallback(
    (episodeId: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in with a creator profile to cue podcasts to the Audio Channel.');
        return;
      }
      const targetChannelId = activeChannelIdRef.current || 'main-stage';
      socketRef.current?.emit('channel:cue-podcast', {
        channelId: targetChannelId,
        episodeId,
      });
      setRole('viewer');
      setViewerSubTab('stage');
      setPreferredMediaChannel('audio');
      notify('Cued episode onto Main Audio Channel.', 'success');
    },
    [hasCreatorProfile, openAuthModal, notify, setRole]
  );

  const cueAudioToChannel = useCallback(
    (
      episode: {
        id: string;
        title: string;
        showName: string;
        host: string;
        audioUrl: string;
        coverUrl?: string;
        durationSeconds?: number;
        topic?: string;
      },
      channelId?: string
    ) => {
      if (!hasCreatorProfile) {
        openAuthModal(
          'login',
          'Sign in with a creator profile to cue podcast broadcasts to the Main Audio Channel.'
        );
        return;
      }
      const targetChannelId = channelId || activeChannelIdRef.current || 'main-stage';
      socketRef.current?.emit('channel:cue-podcast', {
        channelId: targetChannelId,
        episode,
      });
      setRole('viewer');
      setViewerSubTab('stage');
      setPreferredMediaChannel('audio');
      playExternalAudio({
        id: episode.id,
        title: episode.title,
        showName: episode.showName,
        audioUrl: episode.audioUrl,
        coverUrl: episode.coverUrl,
        durationSeconds: episode.durationSeconds,
      }).catch(() => {});
      notify(`Cued "${episode.title}" to the Audio Channel.`, 'success');
    },
    [hasCreatorProfile, openAuthModal, playExternalAudio, setRole, notify]
  );

  const clearCuedAudioFromChannel = useCallback(
    (channelId?: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in with a creator profile to clear the cued broadcast.');
        return;
      }
      const targetChannelId = channelId || activeChannelIdRef.current || 'main-stage';
      socketRef.current?.emit('channel:clear-cued-audio', { channelId: targetChannelId });
      const activeCh = channelsRef.current.find(c => c.id === targetChannelId);
      if (activeCh?.cuedAudio && activePlayingAudioUrl === activeCh.cuedAudio.audioUrl) {
        podcastPlayerRef.current?.pause();
        setIsPodcastPlaying(false);
        setActivePlayingAudioUrl(null);
      }
      notify('Cleared cued audio broadcast.', 'info');
    },
    [hasCreatorProfile, openAuthModal, activePlayingAudioUrl, notify]
  );

  const triggerAudioCueOnChannel = useCallback(
    (cueId: string, channelId?: string): boolean => {
      const preset = getAudioCuePreset(cueId);
      if (!preset) return false;
      if (!hasCreatorProfile) {
        openAuthModal(
          'login',
          'Sign in with a creator profile to merge audio cues into the main stream feed.'
        );
        return false;
      }
      if (!socketRef.current?.connected) {
        notify('Connecting to live studio server — please try again in a moment.', 'error');
        return false;
      }
      const targetChannelId = channelId || activeChannelIdRef.current || 'main-stage';
      socketRef.current.emit('channel:trigger-stinger', {
        channelId: targetChannelId,
        cueId: preset.id,
      });
      // Ensure the sender immediately hears the cue locally even if stage is muted
      if (stageMutedRef.current) {
        playAudioCue(preset.id, Math.max(30, podcastVolume));
      }
      notify(`Merged "${preset.label}" into Main Channel feed.`, 'success');
      return true;
    },
    [hasCreatorProfile, openAuthModal, notify, podcastVolume]
  );

  const value = useMemo<StudioContextValue>(
    () => ({
      viewMode,
      viewerSubTab,
      setViewerSubTab,
      drawerOpen,
      setDrawerOpen,
      activeTopicFilter,
      setActiveTopicFilter,
      setRole,
      socketId,
      connected,
      hasConnectedOnce,
      isBrowserOnline,
      connectionError,
      reconnectSocket,
      actorHeaders,
      channels,
      activeChannelId,
      activeChannel,
      participants,
      connectedUsers,
      messages,
      typingUser,
      floatingReactions,
      preferredMediaChannel,
      setPreferredMediaChannel,
      localBroadcasterStream,
      remoteStageStream,
      effectiveStageStream,
      isSelfBroadcastingActiveChannel,
      multiviewStreams,
      guestStreams,
      localGuestStream,
      viewerAudioLevel,
      setViewerAudioLevel,
      stageMuted,
      setStageMuted,
      rttMs,
      isBroadcasting,
      broadcastingChannelId,
      isPreviewingCamera,
      broadcasterMicMuted,
      broadcasterScreenSharing,
      isRecording,
      lastRecordingUrl,
      streamSourceMode,
      setStreamSourceMode,
      videoDevices,
      audioDevices,
      selectedVideoDeviceId,
      setSelectedVideoDeviceId,
      selectedAudioDeviceId,
      setSelectedAudioDeviceId,
      refreshMediaDevices,
      previewBroadcasterCamera,
      stopBroadcasterPreview,
      applyCaptureSourceChange,
      reconnectViewerStream,
      streamDiagnostics,
      guestJoined,
      guestMode,
      guestMuted,
      authReady,
      authToken,
      authUser,
      loginHistory,
      hasCreatorProfile,
      authModalOpen,
      authModalTab,
      authReason,
      openAuthModal,
      closeAuthModal,
      loginWithGoogle,
      updateProfile,
      logoutAccount,
      profileModalOpen,
      profileModalLoading,
      inspectedProfile,
      openUserProfile,
      closeUserProfile,
      inviteModalOpen,
      inviteModalChannelId,
      openInviteModal,
      closeInviteModal,
      inviteArrival,
      dismissInviteArrival,
      podcastChannels,
      podcastChannelsLoading,
      podcastChannelsError,
      refreshPodcastChannels,
      addPodcastChannelSub,
      removePodcastChannelSub,
      saveChannelEpisodeToCatalog,
      activePlayingAudioUrl,
      externalPlayingMeta,
      playExternalAudio,
      joinChannel,
      subscribeChannelMedia,
      createDynamicChannel,
      deleteDynamicChannel,
      startLiveBroadcast,
      stopLiveBroadcast,
      toggleBroadcasterMic,
      toggleScreenShare,
      toggleRecording,
      updateChannelSettings,
      sendChatMessage,
      emitTyping,
      pinMessage,
      sendReaction,
      createPoll,
      submitVote,
      closePoll,
      myPollVote,
      lastClosedPoll,
      dismissClosedPoll,
      qaQuestions,
      myUpvotedQuestionIds,
      submitQAQuestion,
      toggleQAUpvote,
      moderateQAQuestion,
      joinAsGuest,
      leaveGuestMode,
      toggleGuestMute,
      removeGuestAsHost,
      platformStats,
      sessions,
      refreshAdminData,
      performAdminAction,
      moderationState,
      activeUxTip,
      dismissUxTip,
      helpWidgetOpen,
      setHelpWidgetOpen,
      helpButtonHidden,
      setHelpButtonHidden,
      reportUxFriction,
      botDashboard,
      setBotDashboard,
      refreshBotDashboard,
      episodes,
      playlists,
      podcastSummary,
      podcastSearch,
      setPodcastSearch,
      podcastTopic,
      setPodcastTopic,
      podcastSort,
      setPodcastSort,
      activePlaylistId,
      setActivePlaylistId,
      selectedEpisode,
      selectEpisode,
      isPodcastPlaying,
      podcastPositionSec,
      podcastDurationOverrideSec,
      podcastVolume,
      setPodcastVolume,
      togglePodcastPlayback,
      seekPodcast,
      toggleLikeEpisode,
      addEpisodeComment,
      createPlaylist,
      toggleEpisodeInPlaylist,
      deletePlaylist,
      publishPodcastEpisode,
      importPodcastRssFeed,
      uploadStudioMedia,
      cuePodcastToChannel,
      cueAudioToChannel,
      clearCuedAudioFromChannel,
      lastFiredStinger,
      triggerAudioCueOnChannel,
      addPodcastModalOpen,
      setAddPodcastModalOpen,
      toasts,
      notify,
      dismissToast,
    }),
    [
      viewMode,
      viewerSubTab,
      drawerOpen,
      activeTopicFilter,
      setRole,
      socketId,
      connected,
      hasConnectedOnce,
      isBrowserOnline,
      connectionError,
      reconnectSocket,
      actorHeaders,
      channels,
      activeChannelId,
      activeChannel,
      participants,
      connectedUsers,
      messages,
      typingUser,
      floatingReactions,
      preferredMediaChannel,
      localBroadcasterStream,
      remoteStageStream,
      effectiveStageStream,
      isSelfBroadcastingActiveChannel,
      multiviewStreams,
      guestStreams,
      localGuestStream,
      viewerAudioLevel,
      stageMuted,
      rttMs,
      isBroadcasting,
      broadcastingChannelId,
      isPreviewingCamera,
      broadcasterMicMuted,
      broadcasterScreenSharing,
      isRecording,
      lastRecordingUrl,
      streamSourceMode,
      videoDevices,
      audioDevices,
      selectedVideoDeviceId,
      selectedAudioDeviceId,
      refreshMediaDevices,
      previewBroadcasterCamera,
      stopBroadcasterPreview,
      applyCaptureSourceChange,
      reconnectViewerStream,
      streamDiagnostics,
      guestJoined,
      guestMode,
      guestMuted,
      authReady,
      authToken,
      authUser,
      loginHistory,
      hasCreatorProfile,
      authModalOpen,
      authModalTab,
      authReason,
      openAuthModal,
      closeAuthModal,
      loginWithGoogle,
      updateProfile,
      logoutAccount,
      profileModalOpen,
      profileModalLoading,
      inspectedProfile,
      openUserProfile,
      closeUserProfile,
      inviteModalOpen,
      inviteModalChannelId,
      openInviteModal,
      closeInviteModal,
      inviteArrival,
      dismissInviteArrival,
      podcastChannels,
      podcastChannelsLoading,
      podcastChannelsError,
      refreshPodcastChannels,
      addPodcastChannelSub,
      removePodcastChannelSub,
      saveChannelEpisodeToCatalog,
      activePlayingAudioUrl,
      externalPlayingMeta,
      playExternalAudio,
      joinChannel,
      subscribeChannelMedia,
      createDynamicChannel,
      deleteDynamicChannel,
      startLiveBroadcast,
      stopLiveBroadcast,
      toggleBroadcasterMic,
      toggleScreenShare,
      toggleRecording,
      updateChannelSettings,
      sendChatMessage,
      emitTyping,
      pinMessage,
      sendReaction,
      createPoll,
      submitVote,
      closePoll,
      myPollVote,
      lastClosedPoll,
      dismissClosedPoll,
      qaQuestions,
      myUpvotedQuestionIds,
      submitQAQuestion,
      toggleQAUpvote,
      moderateQAQuestion,
      joinAsGuest,
      leaveGuestMode,
      toggleGuestMute,
      removeGuestAsHost,
      platformStats,
      sessions,
      refreshAdminData,
      performAdminAction,
      moderationState,
      activeUxTip,
      dismissUxTip,
      helpWidgetOpen,
      helpButtonHidden,
      setHelpButtonHidden,
      reportUxFriction,
      botDashboard,
      refreshBotDashboard,
      episodes,
      playlists,
      podcastSummary,
      podcastSearch,
      podcastTopic,
      podcastSort,
      activePlaylistId,
      selectedEpisode,
      selectEpisode,
      isPodcastPlaying,
      podcastPositionSec,
      podcastDurationOverrideSec,
      podcastVolume,
      togglePodcastPlayback,
      seekPodcast,
      toggleLikeEpisode,
      addEpisodeComment,
      createPlaylist,
      toggleEpisodeInPlaylist,
      deletePlaylist,
      publishPodcastEpisode,
      importPodcastRssFeed,
      uploadStudioMedia,
      cuePodcastToChannel,
      cueAudioToChannel,
      clearCuedAudioFromChannel,
      lastFiredStinger,
      triggerAudioCueOnChannel,
      addPodcastModalOpen,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
