import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  AppViewMode,
  AuthUser,
  BroadcastChannelState,
  BroadcastSession,
  ChatMessage,
  ConnectedUserSnapshot,
  PlatformStats,
  PodcastEpisode,
  PodcastPlaylist,
  PodcastSummary,
  ProfileLinks,
  PublicUserProfile,
  RoomParticipant,
  ToastItem,
  ViewerSubTab,
} from '../types/studio';

interface FloatingReaction {
  id: string;
  emoji: string;
  offsetPct: number;
}

interface RegisterPayload {
  email: string;
  password: string;
  displayName: string;
  tagline: string;
  bio: string;
  favoriteTopic: string;
  avatarColor: string;
  links: ProfileLinks;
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
  summary: string;
}

interface StudioContextValue {
  // Navigation & layout
  viewMode: AppViewMode;
  viewerSubTab: ViewerSubTab;
  setViewerSubTab: (tab: ViewerSubTab) => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  activeTopicFilter: string;
  setActiveTopicFilter: (topic: string) => void;
  setRole: (role: AppViewMode) => void;

  // Socket & real-time room state
  socketId: string | null;
  connected: boolean;
  channels: BroadcastChannelState[];
  activeChannelId: string;
  activeChannel: BroadcastChannelState | null;
  participants: RoomParticipant[];
  connectedUsers: ConnectedUserSnapshot[];
  messages: ChatMessage[];
  typingUser: string | null;
  floatingReactions: FloatingReaction[];

  // Audio/Video channel preference
  preferredMediaChannel: 'video' | 'audio';
  setPreferredMediaChannel: (mode: 'video' | 'audio') => void;

  // WebRTC Streams
  localBroadcasterStream: MediaStream | null;
  remoteStageStream: MediaStream | null;
  multiviewStreams: Record<string, MediaStream>;
  guestStreams: Record<string, MediaStream>;
  localGuestStream: MediaStream | null;
  viewerAudioLevel: number;
  setViewerAudioLevel: (val: number) => void;
  stageMuted: boolean;
  setStageMuted: (muted: boolean) => void;
  rttMs: number | null;
  isBroadcasting: boolean;
  broadcasterMicMuted: boolean;
  broadcasterScreenSharing: boolean;
  isRecording: boolean;

  // Guest stage state
  guestJoined: boolean;
  guestMode: 'video' | 'audio';
  guestMuted: boolean;

  // Auth & Profile state
  authToken: string | null;
  authUser: AuthUser | null;
  hasCreatorProfile: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register' | 'profile';
  authReason: string | null;
  openAuthModal: (tab?: 'login' | 'register' | 'profile', reason?: string | null) => void;
  closeAuthModal: () => void;
  loginAccount: (email: string, password: string) => Promise<boolean>;
  registerAccount: (payload: RegisterPayload) => Promise<boolean>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<boolean>;
  logoutAccount: () => Promise<void>;

  // Public Profile Modal
  profileModalOpen: boolean;
  profileModalLoading: boolean;
  inspectedProfile: PublicUserProfile | null;
  openUserProfile: (profileId: string, fallback?: Partial<PublicUserProfile>) => Promise<void>;
  closeUserProfile: () => void;

  // Channel & Stream Actions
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

  // Chat, Polls & Reactions
  sendChatMessage: (text: string, replyTo?: { username: string; text: string } | null) => void;
  emitTyping: (isTyping: boolean) => void;
  pinMessage: (messageId: string | null) => void;
  sendReaction: (emoji: string) => void;
  createPoll: (question: string, options: string[]) => void;
  submitVote: (optionIndex: number) => void;
  closePoll: () => void;

  // Guest actions
  joinAsGuest: (mode: 'video' | 'audio') => Promise<void>;
  leaveGuestMode: () => void;
  toggleGuestMute: () => void;
  removeGuestAsHost: (guestId: string) => void;

  // Admin & Analytics
  platformStats: PlatformStats | null;
  sessions: BroadcastSession[];
  refreshAdminData: () => Promise<void>;
  performAdminAction: (action: 'kick' | 'promote', targetId: string) => void;

  // Podcast Dataset + Likes + Comments + Playlists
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
  cuePodcastToChannel: (episodeId: string) => void;
  addPodcastModalOpen: boolean;
  setAddPodcastModalOpen: (open: boolean) => void;

  // Notifications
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
  const [channels, setChannels] = useState<BroadcastChannelState[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string>('main-stage');
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [connectedUsers, setConnectedUsers] = useState<ConnectedUserSnapshot[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  const [preferredMediaChannel, setPreferredMediaChannel] = useState<'video' | 'audio'>('video');

  // Streams & WebRTC UI state
  const [localBroadcasterStream, setLocalBroadcasterStream] = useState<MediaStream | null>(null);
  const [remoteStageStream, setRemoteStageStream] = useState<MediaStream | null>(null);
  const [multiviewStreams, setMultiviewStreams] = useState<Record<string, MediaStream>>({});
  const [guestStreams, setGuestStreams] = useState<Record<string, MediaStream>>({});
  const [localGuestStream, setLocalGuestStream] = useState<MediaStream | null>(null);
  const [viewerAudioLevel, setViewerAudioLevel] = useState(85);
  const [stageMuted, setStageMuted] = useState(true);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcasterMicMuted, setBroadcasterMicMuted] = useState(false);
  const [broadcasterScreenSharing, setBroadcasterScreenSharing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  // Guest stage state
  const [guestJoined, setGuestJoined] = useState(false);
  const [guestMode, setGuestMode] = useState<'video' | 'audio'>('audio');
  const [guestMuted, setGuestMuted] = useState(false);

  // Auth & Profile state (in memory only)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'profile'>('login');
  const [authReason, setAuthReason] = useState<string | null>(null);

  // Public Profile modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalLoading, setProfileModalLoading] = useState(false);
  const [inspectedProfile, setInspectedProfile] = useState<PublicUserProfile | null>(null);

  // Admin state
  const [platformStats, setPlatformStats] = useState<PlatformStats | null>(null);
  const [sessions, setSessions] = useState<BroadcastSession[]>([]);

  // Podcast Dataset + Likes + Comments + Playlists state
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
  const [podcastVolume, setPodcastVolume] = useState(80);
  const [addPodcastModalOpen, setAddPodcastModalOpen] = useState(false);

  // Notifications
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Mutable refs for real-time callbacks
  const socketRef = useRef<Socket | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const activeChannelIdRef = useRef(activeChannelId);
  const authTokenRef = useRef<string | null>(authToken);
  const authUserRef = useRef<AuthUser | null>(authUser);
  const localBroadcasterStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const localGuestStreamRef = useRef<MediaStream | null>(null);
  const broadcasterPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const guestOutgoingPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const guestIncomingPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const typingTimerRef = useRef<number | null>(null);

  // Web Audio podcast synth refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const synthGainRef = useRef<GainNode | null>(null);
  const synthOscRef = useRef<OscillatorNode | null>(null);
  const podcastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  const notify = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts(prev => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const hasCreatorProfile = Boolean(authUser && authUser.profileCompleted);

  const actorHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      'x-client-id': authUserRef.current?.id || clientActorIdRef.current,
      'x-client-name': authUserRef.current?.displayName || 'Guest Listener',
    };
    if (authTokenRef.current) {
      headers.Authorization = `Bearer ${authTokenRef.current}`;
    }
    return headers;
  }, []);

  // Load ICE servers
  useEffect(() => {
    fetch('/api/rtc-config')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.iceServers && Array.isArray(data.iceServers)) {
          iceServersRef.current = data.iceServers;
        }
      })
      .catch(() => {});
  }, []);

  const stopSynthAudio = useCallback(() => {
    if (podcastTimerRef.current) {
      window.clearInterval(podcastTimerRef.current);
      podcastTimerRef.current = null;
    }
    try {
      synthOscRef.current?.stop();
    } catch {
      // ignore already stopped
    }
    synthOscRef.current = null;
  }, []);

  const startSynthAudio = useCallback((volumePct: number) => {
    stopSynthAudio();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      const osc = audioCtxRef.current.createOscillator();
      const gain = audioCtxRef.current.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(146.83, audioCtxRef.current.currentTime);
      gain.gain.setValueAtTime((volumePct / 100) * 0.035, audioCtxRef.current.currentTime);
      osc.connect(gain);
      gain.connect(audioCtxRef.current.destination);
      osc.start();
      synthOscRef.current = osc;
      synthGainRef.current = gain;
    } catch {
      // AudioContext blocked or unavailable
    }
  }, [stopSynthAudio]);

  useEffect(() => {
    if (synthGainRef.current && audioCtxRef.current) {
      synthGainRef.current.gain.setValueAtTime(
        (podcastVolume / 100) * 0.035,
        audioCtxRef.current.currentTime
      );
    }
  }, [podcastVolume]);

  useEffect(() => {
    return () => {
      stopSynthAudio();
    };
  }, [stopSynthAudio]);

  const fetchPodcasts = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (podcastTopic && podcastTopic !== 'all') params.set('topic', podcastTopic);
      if (activePlaylistId && activePlaylistId !== 'all') params.set('playlist', activePlaylistId);
      if (podcastSearch.trim()) params.set('q', podcastSearch.trim());
      if (podcastSort) params.set('sort', podcastSort);

      const res = await fetch(`/api/podcasts?${params.toString()}`, {
        headers: actorHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      setEpisodes(Array.isArray(data.episodes) ? data.episodes : []);
      if (Array.isArray(data.playlists)) {
        setPlaylists(data.playlists);
      }
      if (data.summary) {
        setPodcastSummary(data.summary);
      }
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

  const closeViewerPeerForChannel = useCallback((channelId: string) => {
    const pc = viewerPeersRef.current.get(channelId);
    if (pc) {
      pc.close();
      viewerPeersRef.current.delete(channelId);
    }
    setMultiviewStreams(prev => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
    if (channelId === activeChannelIdRef.current) {
      setRemoteStageStream(null);
    }
  }, []);

  const closeGuestIncomingPeer = useCallback((guestId: string) => {
    const pc = guestIncomingPeersRef.current.get(guestId);
    if (pc) {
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

  // Initialize Socket.IO connection
  useEffect(() => {
    let activeSocket: Socket | null = null;
    let cancelled = false;

    const setupSocket = async () => {
      let targetUrl = '';
      try {
        const res = await fetch('/api/runtime-config');
        if (res.ok) {
          const cfg = await res.json();
          if (cfg?.socketUrl && typeof cfg.socketUrl === 'string') {
            targetUrl = cfg.socketUrl;
          }
        }
      } catch {
        // Default same-origin
      }
      if (cancelled) return;

      const s = targetUrl ? io(targetUrl) : io();
      activeSocket = s;
      socketRef.current = s;

      s.on('connect', () => {
        setConnected(true);
        setSocketId(s.id || null);
        if (authTokenRef.current) {
          s.emit('auth:authenticate', { token: authTokenRef.current });
        }
      });

      s.on('disconnect', () => {
        setConnected(false);
      });

      s.on('serverError', ({ message }: { message: string }) => {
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
        }
      });

      s.on('channel:deleted', ({ channelId }: { channelId: string }) => {
        setChannels(prev => prev.filter(c => c.id !== channelId));
        closeViewerPeerForChannel(channelId);
      });

      s.on(
        'channel:joined',
        (payload: {
          channel: BroadcastChannelState;
          chatHistory: ChatMessage[];
          participants: RoomParticipant[];
        }) => {
          setActiveChannelId(payload.channel.id);
          setMessages(Array.isArray(payload.chatHistory) ? payload.chatHistory : []);
          setParticipants(Array.isArray(payload.participants) ? payload.participants : []);
          setRemoteStageStream(null);
          if (payload.channel.isLive && payload.channel.broadcasterId && payload.channel.broadcasterId !== s.id) {
            s.emit('watch-stream', { channelId: payload.channel.id, broadcasterId: payload.channel.broadcasterId });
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
        if (Array.isArray(snapshot)) {
          setConnectedUsers(snapshot);
        }
      });

      s.on('newMessage', (msg: ChatMessage) => {
        if (!msg.channelId || msg.channelId === activeChannelIdRef.current) {
          setMessages(prev => [...prev.slice(-79), msg]);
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

      s.on('newPoll', (poll: BroadcastChannelState['activePoll']) => {
        setChannels(prev =>
          prev.map(ch => (ch.id === activeChannelIdRef.current ? { ...ch, activePoll: poll } : ch))
        );
      });

      s.on('updateVotes', (poll: BroadcastChannelState['activePoll']) => {
        setChannels(prev =>
          prev.map(ch => (ch.id === activeChannelIdRef.current ? { ...ch, activePoll: poll } : ch))
        );
      });

      s.on('pollClosed', ({ channelId }: { channelId?: string }) => {
        const target = channelId || activeChannelIdRef.current;
        setChannels(prev => prev.map(ch => (ch.id === target ? { ...ch, activePoll: null } : ch)));
      });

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

      s.on('role:updated', ({ role }: { role: AppViewMode }) => {
        setViewModeState(role);
        notify(`Role updated to ${role}.`, 'success');
      });

      // --- WebRTC Signaling: Broadcaster <-> Viewer ---
      s.on('new-viewer', async ({ viewerId, channelId }: { viewerId: string; channelId?: string }) => {
        const stream = localBroadcasterStreamRef.current;
        if (!stream) return;
        const existing = broadcasterPeersRef.current.get(viewerId);
        if (existing) existing.close();

        const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
        broadcasterPeersRef.current.set(viewerId, pc);
        stream.getTracks().forEach(track => pc.addTrack(track, stream));
        pc.onicecandidate = e => {
          if (e.candidate) {
            s.emit('ice-candidate', { to: viewerId, candidate: e.candidate, channelId });
          }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        s.emit('offer', { to: viewerId, description: pc.localDescription, channelId });
      });

      s.on('viewer-left', ({ viewerId }: { viewerId: string }) => {
        const pc = broadcasterPeersRef.current.get(viewerId);
        if (pc) {
          pc.close();
          broadcasterPeersRef.current.delete(viewerId);
        }
      });

      s.on(
        'offer',
        async ({ from, description, channelId }: { from: string; description: RTCSessionDescriptionInit; channelId?: string }) => {
          const chKey = channelId || activeChannelIdRef.current;
          const existing = viewerPeersRef.current.get(chKey);
          if (existing) existing.close();

          const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
          viewerPeersRef.current.set(chKey, pc);

          pc.ontrack = e => {
            const incoming = e.streams[0];
            if (!incoming) return;
            setMultiviewStreams(prev => ({ ...prev, [chKey]: incoming }));
            if (chKey === activeChannelIdRef.current) {
              setRemoteStageStream(incoming);
            }
          };

          pc.onicecandidate = e => {
            if (e.candidate) {
              s.emit('ice-candidate', { to: from, candidate: e.candidate, channelId: chKey });
            }
          };

          await pc.setRemoteDescription(description);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          s.emit('answer', { to: from, description: pc.localDescription, channelId: chKey });
        }
      );

      s.on('answer', async ({ from, description }: { from: string; description: RTCSessionDescriptionInit }) => {
        const pc = broadcasterPeersRef.current.get(from);
        if (pc) {
          await pc.setRemoteDescription(description);
        }
      });

      s.on(
        'ice-candidate',
        async ({ from, candidate, channelId }: { from: string; candidate: RTCIceCandidateInit; channelId?: string }) => {
          const chKey = channelId || activeChannelIdRef.current;
          const pc = broadcasterPeersRef.current.get(from) || viewerPeersRef.current.get(chKey);
          if (pc && candidate) {
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              // ignore stale candidate
            }
          }
        }
      );

      // --- WebRTC Signaling: Guest Co-Host Stage ---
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
        guestOutgoingPeersRef.current.forEach(p => p.close());
        guestOutgoingPeersRef.current.clear();
        setGuestJoined(false);
        notify('Removed from guest stage by host.', 'info');
      });

      s.on('guest:new-subscriber', async ({ subscriberId, channelId }: { subscriberId: string; channelId?: string }) => {
        const gStream = localGuestStreamRef.current;
        if (!gStream) return;
        const existing = guestOutgoingPeersRef.current.get(subscriberId);
        if (existing) existing.close();
        const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
        guestOutgoingPeersRef.current.set(subscriberId, pc);
        gStream.getTracks().forEach(track => pc.addTrack(track, gStream));
        pc.onicecandidate = e => {
          if (e.candidate) s.emit('guest-ice-candidate', { to: subscriberId, candidate: e.candidate, channelId });
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        s.emit('guest-offer', { to: subscriberId, description: pc.localDescription, channelId });
      });

      s.on(
        'guest-offer',
        async ({ from, description, channelId }: { from: string; description: RTCSessionDescriptionInit; channelId?: string }) => {
          const existing = guestIncomingPeersRef.current.get(from);
          if (existing) existing.close();
          const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
          guestIncomingPeersRef.current.set(from, pc);
          pc.ontrack = e => {
            if (e.streams[0]) {
              setGuestStreams(prev => ({ ...prev, [from]: e.streams[0] }));
            }
          };
          pc.onicecandidate = e => {
            if (e.candidate) s.emit('guest-ice-candidate', { to: from, candidate: e.candidate, channelId });
          };
          await pc.setRemoteDescription(description);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          s.emit('guest-answer', { to: from, description: pc.localDescription, channelId });
        }
      );

      s.on('guest-answer', async ({ from, description }: { from: string; description: RTCSessionDescriptionInit }) => {
        const pc = guestOutgoingPeersRef.current.get(from);
        if (pc) await pc.setRemoteDescription(description);
      });

      s.on('guest-ice-candidate', async ({ from, candidate }: { from: string; candidate: RTCIceCandidateInit }) => {
        const pc = guestOutgoingPeersRef.current.get(from) || guestIncomingPeersRef.current.get(from);
        if (pc && candidate) {
          try {
            await pc.addIceCandidate(candidate);
          } catch {
            // ignore
          }
        }
      });

      // Podcast & Playlist real-time updates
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

  // Poll RTT telemetry from active viewer peer connection
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const pc = viewerPeersRef.current.get(activeChannelIdRef.current);
      if (!pc) {
        setRttMs(null);
        return;
      }
      try {
        const stats = await pc.getStats();
        let found: number | null = null;
        stats.forEach(report => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
            found = Math.round(report.currentRoundTripTime * 1000);
          }
        });
        setRttMs(found);
      } catch {
        setRttMs(null);
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const activeChannel = useMemo(() => {
    return channels.find(c => c.id === activeChannelId) || channels[0] || null;
  }, [channels, activeChannelId]);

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
      if (role === 'admin') {
        // Refresh stats when entering admin
        if (authTokenRef.current) {
          fetch('/api/analytics/platform-stats', { headers: { Authorization: `Bearer ${authTokenRef.current}` } })
            .then(r => (r.ok ? r.json() : null))
            .then(d => d && setPlatformStats(d))
            .catch(() => {});
          fetch('/api/broadcast/sessions', { headers: { Authorization: `Bearer ${authTokenRef.current}` } })
            .then(r => (r.ok ? r.json() : null))
            .then(d => Array.isArray(d) && setSessions(d))
            .catch(() => {});
        }
      }
    },
    [hasCreatorProfile, openAuthModal]
  );

  const loginAccount = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Login failed.', 'error');
          return false;
        }
        setAuthToken(data.token);
        setAuthUser(data.user);
        socketRef.current?.emit('auth:authenticate', { token: data.token });
        if (!data.user.profileCompleted) {
          setAuthModalTab('profile');
          setAuthReason('Complete your display name to unlock creator tools.');
        } else {
          setAuthModalOpen(false);
          notify(`Signed in as ${data.user.displayName}.`, 'success');
        }
        fetchPodcasts();
        return true;
      } catch {
        notify('Unable to reach server during login.', 'error');
        return false;
      }
    },
    [notify, fetchPodcasts]
  );

  const registerAccount = useCallback(
    async (payload: RegisterPayload) => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Registration failed.', 'error');
          return false;
        }
        setAuthToken(data.token);
        setAuthUser(data.user);
        socketRef.current?.emit('auth:authenticate', { token: data.token });
        setAuthModalOpen(false);
        notify(`Welcome, ${data.user.displayName}. Broadcaster & Admin channels unlocked.`, 'success');
        fetchPodcasts();
        return true;
      } catch {
        notify('Unable to reach server during sign up.', 'error');
        return false;
      }
    },
    [notify, fetchPodcasts]
  );

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload) => {
      if (!authTokenRef.current) {
        notify('Please log in first.', 'error');
        return false;
      }
      try {
        const res = await fetch('/api/auth/profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authTokenRef.current}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Could not update profile.', 'error');
          return false;
        }
        setAuthUser(data.user);
        socketRef.current?.emit('auth:authenticate', { token: authTokenRef.current });
        setAuthModalOpen(false);
        notify('Creator profile saved.', 'success');
        fetchPodcasts();
        return true;
      } catch {
        notify('Unable to save profile right now.', 'error');
        return false;
      }
    },
    [notify, fetchPodcasts]
  );

  const logoutAccount = useCallback(async () => {
    if (authTokenRef.current) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authTokenRef.current}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setAuthUser(null);
    setViewModeState('viewer');
    setIsBroadcasting(false);
    socketRef.current?.emit('auth:logout');
    notify('Signed out to Listener mode.', 'info');
    fetchPodcasts();
  }, [notify, fetchPodcasts]);

  const openUserProfile = useCallback(
    async (profileId: string, fallback?: Partial<PublicUserProfile>) => {
      if (!profileId || profileId === 'system') return;
      setProfileModalOpen(true);
      setProfileModalLoading(true);
      if (fallback) {
        setInspectedProfile({
          id: profileId,
          displayName: fallback.displayName || 'Participant',
          role: fallback.role || 'viewer',
          isRegistered: Boolean(fallback.isRegistered),
          tagline: fallback.tagline || 'Superstar Broadcast Hub Participant',
          bio: fallback.bio || 'Active member in the room.',
          favoriteTopic: fallback.favoriteTopic || '#Podcasts',
          avatarColor: fallback.avatarColor || '#6366f1',
          links: fallback.links || {},
          createdAt: fallback.createdAt || new Date().toISOString(),
          activeChannelId: fallback.activeChannelId,
          activeChannelName: fallback.activeChannelName,
        });
      }
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(profileId)}/profile`);
        if (res.ok) {
          const data = await res.json();
          if (data?.profile) {
            setInspectedProfile(data.profile);
          }
        }
      } catch {
        // Fallback stays displayed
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

  const joinChannel = useCallback((channelId: string) => {
    setActiveChannelId(channelId);
    setRemoteStageStream(null);
    socketRef.current?.emit('channel:join', { channelId });
  }, []);

  const subscribeChannelMedia = useCallback((channelId: string) => {
    const target = channels.find(c => c.id === channelId);
    if (target?.isLive && target.broadcasterId && target.broadcasterId !== socketRef.current?.id) {
      socketRef.current?.emit('watch-stream', { channelId, broadcasterId: target.broadcasterId });
    }
  }, [channels]);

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

  const startLiveBroadcast = useCallback(
    async (channelId: string, name: string, topic: string, hostName: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in and complete your profile to go live.');
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } catch {
          // Graceful fallback to audio or synthesized studio canvas if camera unavailable in headless/desktop
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            const canvas = document.createElement('canvas');
            canvas.width = 1280;
            canvas.height = 720;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#0F172A';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.fillStyle = '#818CF8';
              ctx.font = 'bold 42px sans-serif';
              ctx.fillText(name || 'Live Audio Studio', 72, 340);
              ctx.fillStyle = '#94A3B8';
              ctx.font = '24px sans-serif';
              ctx.fillText(`Host: ${hostName || authUserRef.current?.displayName || 'Creator'}`, 72, 395);
            }
            stream = canvas.captureStream(15);
            notify('No camera/mic hardware detected — broadcasting with Studio Canvas feed.', 'info');
          }
        }
        localBroadcasterStreamRef.current = stream;
        cameraTrackRef.current = stream.getVideoTracks()[0] || null;
        setLocalBroadcasterStream(stream);
        setBroadcasterMicMuted(false);
        setBroadcasterScreenSharing(false);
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
    [hasCreatorProfile, openAuthModal, notify]
  );

  const stopLiveBroadcast = useCallback(() => {
    const chId = activeChannel?.id || 'main-stage';
    socketRef.current?.emit('stop-stream', { channelId: chId });
    broadcasterPeersRef.current.forEach(p => p.close());
    broadcasterPeersRef.current.clear();
    if (localBroadcasterStreamRef.current) {
      localBroadcasterStreamRef.current.getTracks().forEach(t => t.stop());
      localBroadcasterStreamRef.current = null;
    }
    cameraTrackRef.current = null;
    setLocalBroadcasterStream(null);
    setIsBroadcasting(false);
    setBroadcasterScreenSharing(false);
    setIsRecording(false);
    notify('Broadcast ended.', 'info');
  }, [activeChannel?.id, notify]);

  const toggleBroadcasterMic = useCallback(() => {
    const stream = localBroadcasterStreamRef.current;
    if (!stream) return;
    const nextMuted = !broadcasterMicMuted;
    stream.getAudioTracks().forEach(t => {
      t.enabled = !nextMuted;
    });
    setBroadcasterMicMuted(nextMuted);
    if (activeChannel) {
      socketRef.current?.emit('channel:update-settings', {
        channelId: activeChannel.id,
        audioChannels: {
          hostMic: activeChannel.audioChannels?.hostMic ?? 80,
          micMuted: nextMuted,
        },
      });
    }
  }, [broadcasterMicMuted, activeChannel]);

  const toggleScreenShare = useCallback(async () => {
    const stream = localBroadcasterStreamRef.current;
    if (!stream) return;
    if (!broadcasterScreenSharing) {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = displayStream.getVideoTracks()[0];
        if (!screenTrack) return;
        for (const pc of broadcasterPeersRef.current.values()) {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(screenTrack);
        }
        screenTrack.onended = () => {
          setBroadcasterScreenSharing(false);
          if (cameraTrackRef.current) {
            for (const pc of broadcasterPeersRef.current.values()) {
              const sender = pc.getSenders().find(s => s.track?.kind === 'video');
              sender?.replaceTrack(cameraTrackRef.current).catch(() => {});
            }
          }
        };
        setBroadcasterScreenSharing(true);
        notify('Screen share active.', 'success');
      } catch {
        notify('Screen share cancelled.', 'info');
      }
    } else {
      if (cameraTrackRef.current) {
        for (const pc of broadcasterPeersRef.current.values()) {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(cameraTrackRef.current);
        }
      }
      setBroadcasterScreenSharing(false);
    }
  }, [broadcasterScreenSharing, notify]);

  const toggleRecording = useCallback(async () => {
    if (!authTokenRef.current || !socketRef.current?.id) return;
    const nextAction = isRecording ? 'stop' : 'start';
    try {
      const res = await fetch('/api/broadcast/recording', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authTokenRef.current}`,
        },
        body: JSON.stringify({ action: nextAction, socketId: socketRef.current.id }),
      });
      if (res.ok) {
        setIsRecording(!isRecording);
        notify(!isRecording ? 'Server recording started.' : 'Recording saved.', 'success');
      }
    } catch {
      notify('Recording toggle failed.', 'error');
    }
  }, [isRecording, notify]);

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

  // Guest Mode controls
  const joinAsGuest = useCallback(
    async (mode: 'video' | 'audio') => {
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
        socketRef.current?.emit('guest:join', {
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
    guestOutgoingPeersRef.current.forEach(p => p.close());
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
    if (!authTokenRef.current) return;
    try {
      const [statsRes, sessRes] = await Promise.all([
        fetch('/api/analytics/platform-stats', {
          headers: { Authorization: `Bearer ${authTokenRef.current}` },
        }),
        fetch('/api/broadcast/sessions', {
          headers: { Authorization: `Bearer ${authTokenRef.current}` },
        }),
      ]);
      if (statsRes.ok) setPlatformStats(await statsRes.json());
      if (sessRes.ok) {
        const s = await sessRes.json();
        if (Array.isArray(s)) setSessions(s);
      }
    } catch {
      // Ignore refresh failure
    }
  }, []);

  const performAdminAction = useCallback((action: 'kick' | 'promote', targetId: string) => {
    socketRef.current?.emit('adminAction', { action, targetId });
  }, []);

  // Podcast Playback & Features
  const selectEpisode = useCallback((ep: PodcastEpisode & { likedByMe?: boolean }) => {
    setSelectedEpisodeId(ep.id);
    setPodcastPositionSec(0);
  }, []);

  const togglePodcastPlayback = useCallback(
    (episode?: PodcastEpisode & { likedByMe?: boolean }) => {
      const target = episode || selectedEpisode;
      if (!target) return;

      if (episode && episode.id !== selectedEpisodeId) {
        setSelectedEpisodeId(episode.id);
        setPodcastPositionSec(0);
        setIsPodcastPlaying(true);
        startSynthAudio(podcastVolume);
        fetch(`/api/podcasts/${encodeURIComponent(episode.id)}/play`, { method: 'POST' }).catch(() => {});
        podcastTimerRef.current = window.setInterval(() => {
          setPodcastPositionSec(prev => (prev + 1 >= target.durationSeconds ? 0 : prev + 1));
        }, 1000);
        return;
      }

      if (isPodcastPlaying) {
        setIsPodcastPlaying(false);
        stopSynthAudio();
      } else {
        setIsPodcastPlaying(true);
        startSynthAudio(podcastVolume);
        fetch(`/api/podcasts/${encodeURIComponent(target.id)}/play`, { method: 'POST' }).catch(() => {});
        podcastTimerRef.current = window.setInterval(() => {
          setPodcastPositionSec(prev => (prev + 1 >= target.durationSeconds ? 0 : prev + 1));
        }, 1000);
      }
    },
    [selectedEpisode, selectedEpisodeId, isPodcastPlaying, podcastVolume, startSynthAudio, stopSynthAudio]
  );

  const seekPodcast = useCallback((sec: number) => {
    setPodcastPositionSec(Math.max(0, Math.floor(sec)));
  }, []);

  const toggleLikeEpisode = useCallback(
    async (episodeId: string) => {
      try {
        const res = await fetch(`/api/podcasts/${encodeURIComponent(episodeId)}/like`, {
          method: 'POST',
          headers: actorHeaders(),
        });
        if (res.ok) {
          await fetchPodcasts();
        }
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
          headers: {
            'Content-Type': 'application/json',
            ...actorHeaders(),
          },
          body: JSON.stringify({ text: clean }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Could not post comment.', 'error');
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
          headers: {
            'Content-Type': 'application/json',
            ...actorHeaders(),
          },
          body: JSON.stringify({ name, episodeId: initialEpisodeId }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Could not create playlist.', 'error');
          return false;
        }
        await fetchPodcasts();
        notify(`Saved playlist "${data.playlist.name}" created.`, 'success');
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
          headers: {
            'Content-Type': 'application/json',
            ...actorHeaders(),
          },
          body: JSON.stringify({ episodeId }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Could not update playlist.', 'error');
          return;
        }
        await fetchPodcasts();
        notify(data.saved ? 'Saved episode to playlist.' : 'Removed episode from playlist.', 'info');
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
          headers: actorHeaders(),
        });
        if (!res.ok) {
          notify('Could not delete playlist.', 'error');
          return;
        }
        if (activePlaylistId === playlistId) {
          setActivePlaylistId('all');
        }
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
      if (!authTokenRef.current) {
        openAuthModal('login', 'Sign in with your profile to publish new podcast episodes.');
        return false;
      }
      try {
        const res = await fetch('/api/podcasts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authTokenRef.current}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Could not publish episode.', 'error');
          return false;
        }
        setAddPodcastModalOpen(false);
        await fetchPodcasts();
        if (data.episode?.id) setSelectedEpisodeId(data.episode.id);
        notify(`Published "${data.episode.title}".`, 'success');
        return true;
      } catch {
        notify('Unable to publish episode right now.', 'error');
        return false;
      }
    },
    [openAuthModal, fetchPodcasts, notify]
  );

  const cuePodcastToChannel = useCallback(
    (episodeId: string) => {
      if (!hasCreatorProfile) {
        openAuthModal('login', 'Sign in with a creator profile to cue podcasts to the Audio Channel.');
        return;
      }
      socketRef.current?.emit('channel:cue-podcast', {
        channelId: activeChannelIdRef.current,
        episodeId,
      });
      setPreferredMediaChannel('audio');
      notify('Cued episode onto active Audio Channel.', 'success');
    },
    [hasCreatorProfile, openAuthModal, notify]
  );

  const value: StudioContextValue = {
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
    multiviewStreams,
    guestStreams,
    localGuestStream,
    viewerAudioLevel,
    setViewerAudioLevel,
    stageMuted,
    setStageMuted,
    rttMs,
    isBroadcasting,
    broadcasterMicMuted,
    broadcasterScreenSharing,
    isRecording,
    guestJoined,
    guestMode,
    guestMuted,
    authToken,
    authUser,
    hasCreatorProfile,
    authModalOpen,
    authModalTab,
    authReason,
    openAuthModal,
    closeAuthModal,
    loginAccount,
    registerAccount,
    updateProfile,
    logoutAccount,
    profileModalOpen,
    profileModalLoading,
    inspectedProfile,
    openUserProfile,
    closeUserProfile,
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
    joinAsGuest,
    leaveGuestMode,
    toggleGuestMute,
    removeGuestAsHost,
    platformStats,
    sessions,
    refreshAdminData,
    performAdminAction,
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
    cuePodcastToChannel,
    addPodcastModalOpen,
    setAddPodcastModalOpen,
    toasts,
    notify,
    dismissToast,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
