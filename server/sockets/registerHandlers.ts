import type { Server, Socket } from 'socket.io';
import type {
  BroadcastChannelRecord,
  ChannelGuest,
  ChatMessage,
  QAModerationAction,
  QAQuestionRecord,
} from '../types';
import {
  channels,
  createChannelRecord,
  getAllSerializedChannels,
  getAuthenticatedUserFromToken,
  persistChannels,
  podcastEpisodes,
  recordCompletedBroadcastSession,
  resolveAuthenticatedUserAsync,
  serializeChannel,
  serializeQAQuestion,
} from '../store';
import { parseCookieHeader, sanitizeHttpUrl, SESSION_COOKIE_NAME } from '../security';
import {
  broadcastAnalyticsUpdate,
  broadcastChannelsSync,
  broadcastPlatformUsers,
  buildPlatformAnalyticsPayload,
  emitChannelPresence,
  getChannelParticipants,
  getPrimaryStreamState,
  recordChatMessageTimestamp,
} from '../realtime';
import {
  checkInboundChatModeration,
  getUserModerationState,
  onHumanChatMessage,
  onHumanUserJoined,
  onPollCreated,
  onStreamStarted,
  triggerUxTipAndLog,
} from '../botOrchestrator';

import { AUDIO_CUE_PRESET_MAP } from '../../src/utils/audioCueEngine';

let userCounter = 0;

export function registerSocketHandlers(io: Server) {
  io.on('connection', (socket: Socket) => {
    userCounter++;

    const safeHandler = (handler: (...args: any[]) => Promise<void> | void) => {
      return async (...args: any[]) => {
        try {
          await handler(...args);
        } catch (error: any) {
          console.error('[Error in socket handler]:', error);
          socket.emit('serverError', {
            message: error?.message || 'An unexpected error occurred processing your request.',
            code: 'INTERNAL_ERROR',
          });
        }
      };
    };

    const cookieTokens = parseCookieHeader(socket.handshake?.headers?.cookie);
    const cookieUser = getAuthenticatedUserFromToken(cookieTokens[SESSION_COOKIE_NAME]);

    const username = cookieUser?.displayName || `Guest_${userCounter}`;
    const defaultChannelId = 'main-stage';
    socket.data = {
      username,
      role: 'viewer',
      userId: cookieUser?.id || null,
      avatarColor: cookieUser?.avatarColor || '#64748b',
      authenticated: Boolean(cookieUser),
      profileCompleted: Boolean(cookieUser?.profileCompleted),
      isAdmin: Boolean(cookieUser?.isAdmin),
      activeChannelId: defaultChannelId,
      broadcasterChannelId: null as string | null,
      connectedAt: new Date().toISOString(),
    };

    const hasCreatorProfile = () =>
      Boolean(socket.data?.authenticated && socket.data?.profileCompleted);
    const isSocketAdmin = () => Boolean(hasCreatorProfile() && socket.data?.isAdmin);

    const getVoterKeyForSocket = (sock: Socket) =>
      String(sock.data?.userId || sock.id);

    const canManageChannelEngagement = (ch: BroadcastChannelRecord) =>
      ch.broadcasterId === socket.id ||
      (!ch.broadcasterId &&
        (ch.hostProfileId === socket.data.userId || ch.slotType === 'main' || isSocketAdmin())) ||
      isSocketAdmin();

    const buildEngagementPayloadForSocket = (sock: Socket, ch: BroadcastChannelRecord) => {
      const voterKey = getVoterKeyForSocket(sock);
      const savedVote = ch.activePoll ? ch.pollVoters.get(voterKey) : undefined;
      return {
        qaQuestions: ch.qaQuestions.map(serializeQAQuestion),
        myPollVote: typeof savedVote === 'number' ? savedVote : null,
        myUpvotedQuestionIds: ch.qaQuestions
          .filter(q => q.upvoterKeys.has(voterKey))
          .map(q => q.id),
      };
    };

    const emitEngagementSync = (sock: Socket, channelId?: string | null) => {
      if (!channelId) return;
      const ch = channels.get(channelId);
      if (!ch) return;
      sock.emit('engagement:sync', {
        channelId: ch.id,
        ...buildEngagementPayloadForSocket(sock, ch),
      });
    };

    const stopSocketBroadcastIfAny = () => {
      const bcId = socket.data.broadcasterChannelId;
      if (!bcId) return;
      const ch = channels.get(bcId);
      if (ch && ch.broadcasterId === socket.id) {
        if (ch.startTime) {
          const durationSeconds = Math.max(1, Math.floor((Date.now() - ch.startTime) / 1000));
          recordCompletedBroadcastSession({
            id: `s${Date.now()}`,
            title: `${ch.name} (${ch.hostName || socket.data.username})`,
            date: new Date().toISOString().split('T')[0],
            duration:
              durationSeconds < 60
                ? `${durationSeconds}s`
                : `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`,
            peak_viewers: Math.max(ch.peakViewers, ch.viewerIds.size, 1),
            channels: [ch.id],
            ended_at: new Date().toISOString(),
          });
        }
        ch.broadcasterId = null;
        ch.peakViewers = 0;
        ch.isLive = false;
        ch.startTime = null;
        const endedPoll = ch.activePoll;
        ch.activePoll = null;
        ch.pollVoters.clear();
        if (ch.slotType === 'main') {
          ch.hostName = '';
          ch.hostProfileId = null;
        }
        socket.data.broadcasterChannelId = null;
        io.emit('channel:updated', serializeChannel(ch));
        if (endedPoll) {
          io.to(`channel:${ch.id}`).emit('pollClosed', {
            channelId: ch.id,
            finalPoll: endedPoll,
          });
        }
        io.emit('stream-status', getPrimaryStreamState());
        broadcastChannelsSync(io);
      }
    };

    const joinChannelRoom = (channelId: string) => {
      const targetId = channels.has(channelId) ? channelId : defaultChannelId;
      const previousId = socket.data.activeChannelId;

      if (previousId && previousId !== targetId) {
        socket.leave(`channel:${previousId}`);
        const prevCh = channels.get(previousId);
        if (prevCh) {
          prevCh.viewerIds.delete(socket.id);
          if (prevCh.guests.delete(socket.id)) {
            io.to(`channel:${previousId}`).emit('guest:left', {
              channelId: previousId,
              guestId: socket.id,
            });
          }
          io.emit('channel:updated', serializeChannel(prevCh));
          emitChannelPresence(io, previousId);
        }
      }

      socket.data.activeChannelId = targetId;
      socket.join(`channel:${targetId}`);
      const ch = channels.get(targetId)!;
      if (ch.broadcasterId !== socket.id) {
        ch.viewerIds.add(socket.id);
      }
      if (ch.isLive) {
        ch.peakViewers = Math.max(ch.peakViewers, ch.viewerIds.size);
      }

      socket.emit('channel:joined', {
        channel: serializeChannel(ch),
        chatHistory: ch.chatHistory,
        participants: getChannelParticipants(io, targetId),
        ...buildEngagementPayloadForSocket(socket, ch),
      });
      socket.emit(
        'chat:moderation-state',
        getUserModerationState(getVoterKeyForSocket(socket), targetId)
      );
      onHumanUserJoined(io, targetId, socket.data.username || 'Guest', Boolean(socket.data.authenticated));

      broadcastChannelsSync(io);
      emitChannelPresence(io, targetId);
      broadcastPlatformUsers(io);
      broadcastAnalyticsUpdate(io);
    };

    // Initial sync & join default channel
    socket.emit('channels:sync', getAllSerializedChannels());
    joinChannelRoom(defaultChannelId);
    socket.emit('stream-status', getPrimaryStreamState());

    socket.on(
      'auth:authenticate',
      safeHandler(async ({ token }: { token?: string } = {}) => {
        const user = await resolveAuthenticatedUserAsync(token);
        if (!user) {
          socket.data.authenticated = false;
          socket.data.profileCompleted = false;
          socket.data.isAdmin = false;
          socket.data.userId = null;
          socket.data.avatarColor = '#64748b';
          socket.emit('auth:verified', {
            authenticated: false,
            profileCompleted: false,
            user: null,
          });
          return;
        }
        socket.data.userId = user.id;
        socket.data.authenticated = true;
        socket.data.profileCompleted = user.profileCompleted;
        socket.data.isAdmin = Boolean(user.isAdmin);
        socket.data.avatarColor = user.avatarColor || '#6366f1';
        if (user.displayName) {
          socket.data.username = user.displayName;
        }
        socket.emit('auth:verified', {
          authenticated: true,
          profileCompleted: user.profileCompleted,
          user: {
            id: user.id,
            email: user.email,
            displayName: user.displayName,
            tagline: user.tagline,
            bio: user.bio,
            favoriteTopic: user.favoriteTopic,
            avatarColor: user.avatarColor,
            links: user.links,
            profileCompleted: user.profileCompleted,
            isAdmin: Boolean(user.isAdmin),
            createdAt: user.createdAt,
          },
        });
        if (user.profileCompleted) {
          socket.emit('analytics:update', buildPlatformAnalyticsPayload(io));
        }
        if (socket.data.activeChannelId) {
          emitChannelPresence(io, socket.data.activeChannelId);
          emitEngagementSync(socket, socket.data.activeChannelId);
        }
        broadcastPlatformUsers(io);
      })
    );

    socket.on(
      'auth:logout',
      safeHandler(async () => {
        stopSocketBroadcastIfAny();
        socket.data.userId = null;
        socket.data.authenticated = false;
        socket.data.profileCompleted = false;
        socket.data.isAdmin = false;
        socket.data.avatarColor = '#64748b';
        socket.data.role = 'viewer';
        socket.data.username = `Guest_${userCounter}`;
        if (socket.data.activeChannelId) {
          emitChannelPresence(io, socket.data.activeChannelId);
          emitEngagementSync(socket, socket.data.activeChannelId);
        }
        broadcastPlatformUsers(io);
        broadcastAnalyticsUpdate(io);
      })
    );

    socket.on(
      'channel:join',
      safeHandler(async ({ channelId }: { channelId?: string } = {}) => {
        if (!channelId || typeof channelId !== 'string') return;
        const cleanId = channelId.trim().slice(0, 64);
        if (!channels.has(cleanId)) {
          socket.emit('channel:not-found', {
            channelId: cleanId,
            message: 'That channel is no longer available. Returned to the Main Channel.',
          });
          joinChannelRoom(defaultChannelId);
          return;
        }
        joinChannelRoom(cleanId);
      })
    );

    socket.on(
      'channel:create',
      safeHandler(
        async ({
          name,
          topic,
          hostName,
        }: {
          name?: string;
          topic?: string;
          hostName?: string;
        } = {}) => {
          if (!hasCreatorProfile()) {
            socket.emit('auth:required', {
              message: 'Please log in and complete your profile to create broadcast channels.',
            });
            return;
          }
          const cleanName = (name || '').trim().slice(0, 60);
          if (!cleanName) {
            socket.emit('serverError', { message: 'Channel name is required.' });
            return;
          }
          const slug =
            cleanName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'channel';
          const id = channels.has(slug)
            ? `${slug}-${Date.now().toString(36).slice(-4)}`
            : slug;
          const ch = createChannelRecord(
            id,
            cleanName,
            (topic || '#LiveMusic').trim().slice(0, 40) || '#LiveMusic',
            (hostName || socket.data.username).trim().slice(0, 40),
            'custom',
            socket.data.userId || socket.id
          );
          channels.set(id, ch);
          persistChannels();
          broadcastChannelsSync(io);
          joinChannelRoom(id);
          socket.emit('channel:created', serializeChannel(ch));
        }
      )
    );

    socket.on(
      'channel:delete',
      safeHandler(async ({ channelId }: { channelId?: string } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            message: 'Please log in and complete your profile to manage channels.',
          });
          return;
        }
        if (!channelId || channelId === 'main-stage' || !channels.has(channelId)) {
          socket.emit('serverError', { message: 'Cannot delete the Main Channel.' });
          return;
        }
        const ch = channels.get(channelId)!;
        const isOwner =
          ch.hostProfileId === socket.data.userId ||
          ch.hostProfileId === socket.id ||
          ch.broadcasterId === socket.id;
        if (!isOwner && !isSocketAdmin()) {
          socket.emit('serverError', {
            message: 'Only the channel creator or an admin can delete this channel.',
          });
          return;
        }
        if (ch.isLive && ch.broadcasterId && ch.broadcasterId !== socket.id && !isSocketAdmin()) {
          socket.emit('serverError', {
            message: 'Cannot delete a channel currently broadcasting another host.',
          });
          return;
        }
        for (const sock of io.sockets.sockets.values()) {
          if (sock.data?.activeChannelId === channelId) {
            sock.leave(`channel:${channelId}`);
            sock.data.activeChannelId = defaultChannelId;
            sock.join(`channel:${defaultChannelId}`);
            const mainCh = channels.get(defaultChannelId)!;
            if (mainCh.broadcasterId !== sock.id) mainCh.viewerIds.add(sock.id);
            sock.emit('channel:joined', {
              channel: serializeChannel(mainCh),
              chatHistory: mainCh.chatHistory,
              participants: getChannelParticipants(io, defaultChannelId),
              ...buildEngagementPayloadForSocket(sock, mainCh),
            });
          }
          if (sock.data?.broadcasterChannelId === channelId) {
            sock.data.broadcasterChannelId = null;
          }
        }
        channels.delete(channelId);
        persistChannels();
        broadcastChannelsSync(io);
        io.emit('channel:deleted', { channelId });
        emitChannelPresence(io, defaultChannelId);
        broadcastPlatformUsers(io);
        broadcastAnalyticsUpdate(io);
      })
    );

    socket.on(
      'set-role',
      safeHandler(async ({ role }: { role?: string } = {}) => {
        if ((role === 'broadcaster' || role === 'admin') && !hasCreatorProfile()) {
          socket.data.role = 'viewer';
          socket.emit('auth:required', {
            requestedRole: role,
            message: 'Log in and create a profile to unlock Broadcaster and Admin channels.',
          });
          return;
        }
        if (role === 'viewer' || role === 'broadcaster' || role === 'admin') {
          socket.data.role = role;
          if (role === 'admin' && hasCreatorProfile()) {
            socket.emit('analytics:update', buildPlatformAnalyticsPayload(io));
          }
          emitChannelPresence(io, socket.data.activeChannelId || defaultChannelId);
          broadcastPlatformUsers(io);
          broadcastAnalyticsUpdate(io);
        }
      })
    );

    socket.on(
      'set-username',
      safeHandler(async ({ username: newName }: { username?: string } = {}) => {
        const clean = (newName || '').trim().slice(0, 32);
        if (!clean) return;
        socket.data.username = clean;
        for (const ch of channels.values()) {
          const guest = ch.guests.get(socket.id);
          if (guest) {
            guest.username = clean;
            io.emit('channel:updated', serializeChannel(ch));
          }
        }
        if (socket.data.activeChannelId) {
          emitChannelPresence(io, socket.data.activeChannelId);
        }
        if (
          socket.data.broadcasterChannelId &&
          socket.data.broadcasterChannelId !== socket.data.activeChannelId
        ) {
          emitChannelPresence(io, socket.data.broadcasterChannelId);
        }
        broadcastPlatformUsers(io);
      })
    );

    socket.on('check-stream-status', () => {
      const activeId = socket.data.activeChannelId || defaultChannelId;
      const ch = channels.get(activeId);
      socket.emit('channels:sync', getAllSerializedChannels());
      if (ch) {
        socket.emit('channel:updated', serializeChannel(ch));
      }
      socket.emit('stream-status', getPrimaryStreamState());
    });

    socket.on(
      'start-stream',
      safeHandler(async (payload: any = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Log in and create a profile to start a live broadcast.',
          });
          return;
        }
        const requestedChannelId =
          payload?.channelId ||
          socket.data.broadcasterChannelId ||
          socket.data.activeChannelId ||
          defaultChannelId;
        let ch = channels.get(requestedChannelId);
        if (!ch) {
          ch = createChannelRecord(
            requestedChannelId,
            payload?.channelName || 'Live Stage',
            payload?.topic || '#LiveMusic',
            payload?.hostName || socket.data.username,
            'custom',
            socket.data.userId || socket.id
          );
          channels.set(requestedChannelId, ch);
        }

        if (ch.isLive && ch.broadcasterId && ch.broadcasterId !== socket.id) {
          socket.emit('serverError', {
            message: `Channel "${ch.name}" already has an active broadcaster.`,
          });
          return;
        }

        if (socket.data.broadcasterChannelId && socket.data.broadcasterChannelId !== ch.id) {
          const oldCh = channels.get(socket.data.broadcasterChannelId);
          if (oldCh && oldCh.broadcasterId === socket.id) {
            oldCh.broadcasterId = null;
            oldCh.isLive = false;
            oldCh.startTime = null;
            if (oldCh.slotType === 'main') {
              oldCh.hostName = '';
              oldCh.hostProfileId = null;
            }
            io.emit('channel:updated', serializeChannel(oldCh));
          }
        }

        if (payload?.channelName)
          ch.name = String(payload.channelName).trim().slice(0, 60) || ch.name;
        if (payload?.topic) ch.topic = String(payload.topic).trim().slice(0, 40) || ch.topic;
        ch.hostName = String(payload?.hostName || socket.data.username || 'Host')
          .trim()
          .slice(0, 40);
        ch.hostProfileId = socket.data.userId || socket.id;
        if (payload?.scene) ch.scene = String(payload.scene).slice(0, 80);

        ch.isLive = true;
        ch.broadcasterId = socket.id;
        ch.startTime = Date.now();
        ch.viewerIds.delete(socket.id);
        ch.peakViewers = Math.max(1, ch.viewerIds.size);
        socket.data.broadcasterChannelId = ch.id;
        socket.join(`channel:${ch.id}`);

        if (ch.slotType === 'custom') persistChannels();

        const sysMsg: ChatMessage = {
          id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          channelId: ch.id,
          senderId: 'system',
          senderProfileId: 'system',
          senderAvatarColor: '#6366f1',
          username: 'SYSTEM',
          text: `${ch.hostName} is now live on ${ch.name}.`,
          type: 'system',
          timestamp: new Date().toISOString(),
        };
        ch.chatHistory.push(sysMsg);
        if (ch.chatHistory.length > 50) ch.chatHistory.shift();

        broadcastChannelsSync(io);
        io.emit('channel:updated', serializeChannel(ch));
        io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        emitChannelPresence(io, ch.id);
        io.emit('stream-status', getPrimaryStreamState());
        broadcastPlatformUsers(io);
        broadcastAnalyticsUpdate(io);
        onStreamStarted(io, ch.id);
      })
    );

    socket.on(
      'stop-stream',
      safeHandler(async (payload: any = {}) => {
        const chId = payload?.channelId || socket.data.broadcasterChannelId;
        if (!chId) return;
        const ch = channels.get(chId);
        if (ch && ch.broadcasterId === socket.id) {
          stopSocketBroadcastIfAny();
          const sysMsg: ChatMessage = {
            id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            channelId: ch.id,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#6366f1',
            username: 'SYSTEM',
            text: `The live stream on ${ch.name} has ended.`,
            type: 'system',
            timestamp: new Date().toISOString(),
          };
          ch.chatHistory.push(sysMsg);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();
          io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
          emitChannelPresence(io, ch.id);
          broadcastPlatformUsers(io);
          broadcastAnalyticsUpdate(io);
        }
      })
    );

    socket.on(
      'channel:update-settings',
      safeHandler(async (payload: any = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Log in and create a profile to update broadcast settings.',
          });
          return;
        }
        const chId =
          payload?.channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId;
        const ch = chId ? channels.get(chId) : null;
        if (!ch) return;
        if (ch.broadcasterId && ch.broadcasterId !== socket.id) return;

        if (typeof payload.name === 'string' && payload.name.trim())
          ch.name = payload.name.trim().slice(0, 60);
        if (typeof payload.hostName === 'string' && payload.hostName.trim())
          ch.hostName = payload.hostName.trim().slice(0, 40);
        if (typeof payload.topic === 'string' && payload.topic.trim())
          ch.topic = payload.topic.trim().slice(0, 40);
        if (typeof payload.scene === 'string' && payload.scene.trim())
          ch.scene = payload.scene.trim().slice(0, 80);
        if (
          typeof payload.themeColor === 'string' &&
          /^#[0-9a-fA-F]{6}$/.test(payload.themeColor.trim())
        ) {
          ch.themeColor = payload.themeColor.trim();
        }
        if (payload.lowerThird && typeof payload.lowerThird === 'object') {
          ch.lowerThird = {
            enabled: Boolean(payload.lowerThird.enabled),
            text: String(payload.lowerThird.text || ch.lowerThird.text).slice(0, 120),
          };
        }
        if (payload.audioChannels && typeof payload.audioChannels === 'object') {
          ch.audioChannels = {
            hostMic: Math.min(
              100,
              Math.max(0, Number(payload.audioChannels.hostMic ?? ch.audioChannels.hostMic))
            ),
            micMuted: Boolean(payload.audioChannels.micMuted ?? ch.audioChannels.micMuted),
          };
        }
        if (ch.slotType === 'custom') persistChannels();
        broadcastChannelsSync(io);
        io.emit('channel:updated', serializeChannel(ch));
      })
    );

    socket.on(
      'channel:cue-podcast',
      safeHandler(
        async (payload: {
          channelId?: string;
          episodeId?: string;
          episode?: {
            id?: string;
            title?: string;
            showName?: string;
            host?: string;
            audioUrl?: string;
            coverUrl?: string;
            durationSeconds?: number;
            topic?: string;
          };
        } = {}) => {
          if (!hasCreatorProfile()) {
            socket.emit('auth:required', {
              requestedRole: 'broadcaster',
              message: 'Log in and create a profile to cue podcast broadcasts onto the Audio Channel.',
            });
            return;
          }
          const chId =
            payload.channelId ||
            socket.data.broadcasterChannelId ||
            socket.data.activeChannelId ||
            defaultChannelId;
          const ch = channels.get(chId);
          if (!ch) return;
          if (ch.broadcasterId && ch.broadcasterId !== socket.id) return;

          const catalogEp = payload.episodeId
            ? podcastEpisodes.find(item => item.id === payload.episodeId)
            : undefined;

          let cuedAudio: BroadcastChannelRecord['cuedAudio'] = null;
          let labelTitle = '';
          let labelShow = '';

          if (catalogEp) {
            if (!catalogEp.audioUrl) {
              socket.emit('serverError', {
                message: 'That episode does not have a playable audio stream URL yet.',
              });
              return;
            }
            cuedAudio = {
              id: catalogEp.id,
              title: catalogEp.title.slice(0, 140),
              showName: catalogEp.showName.slice(0, 80),
              host: catalogEp.host.slice(0, 60),
              audioUrl: catalogEp.audioUrl,
              coverUrl: catalogEp.coverUrl,
              durationSeconds: Math.max(0, Number(catalogEp.durationSeconds) || 0),
              topic: catalogEp.topic,
              cuedBy: String(socket.data.username || 'Host').slice(0, 40),
              cuedAt: new Date().toISOString(),
            };
            labelTitle = catalogEp.title;
            labelShow = `${catalogEp.showName} #${catalogEp.episodeNumber}`;
          } else if (payload.episode?.audioUrl && payload.episode?.title) {
            const rawAudio = String(payload.episode.audioUrl).trim();
            const safeAudio = rawAudio.startsWith('/api/media/')
              ? rawAudio
              : sanitizeHttpUrl(rawAudio);
            if (!safeAudio) {
              socket.emit('serverError', {
                message: 'Podcast episode audio URL must be a valid public HTTP/HTTPS stream.',
              });
              return;
            }
            const safeCover = payload.episode.coverUrl
              ? sanitizeHttpUrl(payload.episode.coverUrl)
              : undefined;
            const showName = String(payload.episode.showName || 'Podcast Channel').trim().slice(0, 80);
            const title = String(payload.episode.title).trim().slice(0, 140);
            cuedAudio = {
              id: String(payload.episode.id || `cue-${Date.now().toString(36)}`).slice(0, 120),
              title,
              showName,
              host: String(payload.episode.host || showName).trim().slice(0, 60),
              audioUrl: safeAudio,
              coverUrl: safeCover,
              durationSeconds: Math.max(0, Number(payload.episode.durationSeconds) || 0),
              topic: String(payload.episode.topic || '#Podcasts').trim().slice(0, 32),
              cuedBy: String(socket.data.username || 'Host').slice(0, 40),
              cuedAt: new Date().toISOString(),
            };
            labelTitle = title;
            labelShow = showName;
          } else {
            return;
          }

          ch.cuedAudio = cuedAudio;
          ch.topic = cuedAudio.topic || '#Podcasts';
          ch.scene = `Audio Channel: ${labelShow}`;
          ch.lowerThird = {
            enabled: true,
            text: `Audio Broadcast: ${labelTitle} (${cuedAudio.host})`,
          };

          if (ch.slotType === 'custom') persistChannels();

          const sysMsg: ChatMessage = {
            id: `podcue-${Date.now()}`,
            channelId: ch.id,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#f59e0b',
            username: 'SYSTEM',
            text: `Audio Channel cued: "${labelTitle}" (${labelShow}). Switch to Audio Channel to listen.`,
            type: 'system',
            timestamp: new Date().toISOString(),
          };
          ch.chatHistory.push(sysMsg);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();

          broadcastChannelsSync(io);
          io.emit('channel:updated', serializeChannel(ch));
          io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        }
      )
    );

    socket.on(
      'channel:clear-cued-audio',
      safeHandler(async ({ channelId }: { channelId?: string } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Log in with a creator profile to clear the cued Audio Channel broadcast.',
          });
          return;
        }
        const chId =
          channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(chId);
        if (!ch || !ch.cuedAudio) return;
        if (ch.broadcasterId && ch.broadcasterId !== socket.id) return;

        ch.cuedAudio = null;
        if (!ch.isLive) {
          ch.scene = 'Video Channel: Main Cam';
          ch.lowerThird = { enabled: false, text: `${ch.name} — Live Broadcast` };
        }
        if (ch.slotType === 'custom') persistChannels();

        broadcastChannelsSync(io);
        io.emit('channel:updated', serializeChannel(ch));
      })
    );

    let lastStingerTriggeredAt = 0;
    socket.on(
      'channel:trigger-stinger',
      safeHandler(async ({ channelId, cueId }: { channelId?: string; cueId?: string } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Sign in with a creator profile to merge audio cues into the main stream feed.',
          });
          return;
        }
        const cleanCueId = typeof cueId === 'string' ? cueId.trim() : '';
        const preset = AUDIO_CUE_PRESET_MAP[cleanCueId];
        if (!preset) {
          socket.emit('serverError', {
            message: 'Unknown broadcast audio cue selected.',
            code: 'INVALID_AUDIO_CUE',
          });
          return;
        }
        const now = Date.now();
        if (now - lastStingerTriggeredAt < 1200) {
          return;
        }
        const chId =
          channelId ||
          socket.data.broadcasterChannelId ||
          socket.data.activeChannelId ||
          defaultChannelId;
        const ch = channels.get(chId);
        if (!ch) return;
        if (ch.broadcasterId && ch.broadcasterId !== socket.id) {
          socket.emit('serverError', {
            message: 'Only the active broadcaster can merge sound cues onto this live feed.',
            code: 'NOT_BROADCASTER',
          });
          return;
        }
        lastStingerTriggeredAt = now;
        const cueEvent = {
          id: `stinger-${now}-${Math.random().toString(36).slice(2, 6)}`,
          channelId: ch.id,
          cueId: preset.id,
          label: preset.label,
          category: preset.category,
          durationSec: preset.durationSec,
          triggeredBy: String(socket.data.username || 'Host').slice(0, 40),
          triggeredAt: new Date(now).toISOString(),
        };
        io.to(`channel:${ch.id}`).emit('channel:stinger-fired', cueEvent);
      })
    );

    // WebRTC media subscription
    socket.on(
      'watch-stream',
      safeHandler(
        async ({
          broadcasterId,
          channelId,
        }: { broadcasterId?: string; channelId?: string } = {}) => {
          const targetChannel = channelId
            ? channels.get(channelId)
            : Array.from(channels.values()).find(c => c.broadcasterId === broadcasterId);
          const targetBroadcaster = targetChannel?.broadcasterId || broadcasterId;
          if (!targetChannel?.isLive || !targetBroadcaster || targetBroadcaster === socket.id) {
            return;
          }
          const broadcasterSocket = io.sockets.sockets.get(targetBroadcaster);
          if (!broadcasterSocket) {
            targetChannel.isLive = false;
            targetChannel.broadcasterId = null;
            targetChannel.startTime = null;
            io.emit('channel:updated', serializeChannel(targetChannel));
            broadcastChannelsSync(io);
            socket.emit('serverError', {
              message: 'Broadcaster stream socket went offline. Channel returned to standby.',
            });
            return;
          }
          io.to(targetBroadcaster).emit('new-viewer', {
            viewerId: socket.id,
            channelId: targetChannel.id,
          });
        }
      )
    );

    const canSignalPeer = (targetSocketId: string, channelId?: string): boolean => {
      if (!targetSocketId || targetSocketId === socket.id) return false;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (!targetSocket) return false;
      if (channelId && channels.has(channelId)) {
        const ch = channels.get(channelId)!;
        if (ch.broadcasterId === socket.id || ch.broadcasterId === targetSocketId) {
          return true;
        }
      }
      for (const ch of channels.values()) {
        if (
          ch.isLive &&
          ((ch.broadcasterId === socket.id && targetSocket.data?.activeChannelId === ch.id) ||
            (ch.broadcasterId === targetSocketId && socket.data?.activeChannelId === ch.id))
        ) {
          return true;
        }
      }
      return false;
    };

    socket.on('offer', ({ to, description, channelId }: any = {}) => {
      if (!to || !description || !canSignalPeer(String(to), channelId)) return;
      io.to(to).emit('offer', { from: socket.id, description, channelId });
    });

    socket.on('answer', ({ to, description, channelId }: any = {}) => {
      if (!to || !description || !canSignalPeer(String(to), channelId)) return;
      io.to(to).emit('answer', { from: socket.id, description, channelId });
    });

    socket.on('ice-candidate', ({ to, candidate, channelId }: any = {}) => {
      if (!to || !candidate || !canSignalPeer(String(to), channelId)) return;
      io.to(to).emit('ice-candidate', { from: socket.id, candidate, channelId });
    });

    // Guest Co-Host Signaling
    socket.on(
      'guest:join',
      safeHandler(async ({ channelId, mode }: { channelId?: string; mode?: 'video' | 'audio' } = {}) => {
        const targetId =
          channelId && channels.has(channelId)
            ? channelId
            : socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (!ch) return;

        const cleanMode: 'video' | 'audio' = mode === 'video' ? 'video' : 'audio';
        const guestRecord: ChannelGuest = {
          socketId: socket.id,
          profileId: socket.data.userId || socket.id,
          avatarColor: socket.data.avatarColor || '#64748b',
          username: socket.data.username || 'Guest',
          mode: cleanMode,
          muted: false,
          joinedAt: Date.now(),
        };
        ch.guests.set(socket.id, guestRecord);

        const sysMsg: ChatMessage = {
          id: `guest-join-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          channelId: ch.id,
          senderId: 'system',
          senderProfileId: 'system',
          senderAvatarColor: '#6366f1',
          username: 'SYSTEM',
          text: `${guestRecord.username} joined ${ch.name} as a Guest (${
            cleanMode === 'video' ? 'Video + Audio' : 'Audio Only'
          }).`,
          type: 'system',
          timestamp: new Date().toISOString(),
        };
        ch.chatHistory.push(sysMsg);
        if (ch.chatHistory.length > 50) ch.chatHistory.shift();

        broadcastChannelsSync(io);
        io.emit('channel:updated', serializeChannel(ch));
        io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        io.to(`channel:${ch.id}`).emit('guest:joined', { channelId: ch.id, guest: guestRecord });
      })
    );

    socket.on(
      'guest:leave',
      safeHandler(
        async ({
          channelId,
          targetGuestId,
        }: { channelId?: string; targetGuestId?: string } = {}) => {
          const targetId =
            channelId && channels.has(channelId)
              ? channelId
              : socket.data.activeChannelId || defaultChannelId;
          const ch = channels.get(targetId);
          if (!ch) return;

          const removeId =
            targetGuestId && ch.broadcasterId === socket.id ? targetGuestId : socket.id;
          if (ch.guests.delete(removeId)) {
            broadcastChannelsSync(io);
            io.emit('channel:updated', serializeChannel(ch));
            io.to(`channel:${ch.id}`).emit('guest:left', { channelId: ch.id, guestId: removeId });
            if (removeId !== socket.id) {
              io.to(removeId).emit('guest:removed', { channelId: ch.id });
            }
          }
        }
      )
    );

    socket.on(
      'guest:toggle-mute',
      safeHandler(async ({ channelId, muted }: { channelId?: string; muted?: boolean } = {}) => {
        const targetId =
          channelId && channels.has(channelId)
            ? channelId
            : socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (!ch) return;
        const guest = ch.guests.get(socket.id);
        if (guest) {
          guest.muted = Boolean(muted);
          broadcastChannelsSync(io);
          io.emit('channel:updated', serializeChannel(ch));
        }
      })
    );

    socket.on(
      'guest:watch',
      safeHandler(async ({ channelId, guestId }: { channelId?: string; guestId?: string } = {}) => {
        if (!guestId || guestId === socket.id) return;
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch?.guests.has(guestId)) {
          io.to(guestId).emit('guest:new-subscriber', {
            subscriberId: socket.id,
            channelId: ch.id,
          });
        }
      })
    );

    const canGuestSignalPeer = (targetSocketId: string, channelId?: string): boolean => {
      if (!targetSocketId || targetSocketId === socket.id) return false;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (!targetSocket) return false;
      const ch = channelId ? channels.get(channelId) : undefined;
      if (ch) {
        return ch.guests.has(socket.id) || ch.guests.has(targetSocketId);
      }
      for (const room of channels.values()) {
        if (room.guests.has(socket.id) || room.guests.has(targetSocketId)) {
          return true;
        }
      }
      return false;
    };

    socket.on('guest-offer', ({ to, description, channelId }: any = {}) => {
      if (!to || !description || !canGuestSignalPeer(String(to), channelId)) return;
      io.to(to).emit('guest-offer', { from: socket.id, description, channelId });
    });

    socket.on('guest-answer', ({ to, description, channelId }: any = {}) => {
      if (!to || !description || !canGuestSignalPeer(String(to), channelId)) return;
      io.to(to).emit('guest-answer', { from: socket.id, description, channelId });
    });

    socket.on('guest-ice-candidate', ({ to, candidate, channelId }: any = {}) => {
      if (!to || !candidate || !canGuestSignalPeer(String(to), channelId)) return;
      io.to(to).emit('guest-ice-candidate', { from: socket.id, candidate, channelId });
    });

    // Live Chat, Typing, Pins, Reactions & Polls
    socket.on(
      'sendMessage',
      safeHandler(
        async ({
          text,
          channelId,
          senderRole,
          replyTo,
        }: {
          text?: string;
          channelId?: string;
          senderRole?: string;
          replyTo?: { username: string; text: string } | null;
        } = {}) => {
          const cleanText = (text || '').trim().slice(0, 600);
          if (!cleanText) return;

          const targetChannelId =
            channelId && channels.has(channelId)
              ? channelId
              : senderRole === 'broadcaster' && socket.data.broadcasterChannelId
              ? socket.data.broadcasterChannelId
              : socket.data.activeChannelId || defaultChannelId;
          const ch = channels.get(targetChannelId);
          if (!ch) return;

          const actorKey = getVoterKeyForSocket(socket);
          const isBroadcaster = senderRole === 'broadcaster' || ch.broadcasterId === socket.id;
          const hostLabel = ch.hostName || socket.data.username || 'Host';
          const authorName = isBroadcaster ? `${hostLabel} (Host)` : socket.data.username;
          const type: 'broadcaster' | 'viewer' = isBroadcaster ? 'broadcaster' : 'viewer';

          const modCheck = checkInboundChatModeration({
            io,
            socket,
            channelId: ch.id,
            actorKey,
            username: authorName,
            text: cleanText,
            isAdmin: isSocketAdmin(),
            isBot: false,
          });
          if (!modCheck.allowed) {
            socket.emit('serverError', {
              message: modCheck.reason || 'Message blocked by room moderation.',
              code: 'MODERATION_BLOCKED',
            });
            return;
          }

          const messageData: ChatMessage = {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            channelId: ch.id,
            senderId: socket.id,
            senderProfileId: socket.data.userId || socket.id,
            senderAvatarColor: socket.data.avatarColor || '#64748b',
            username: authorName,
            text: cleanText,
            type,
            timestamp: new Date().toISOString(),
            replyTo: replyTo || null,
            isBot: false,
          };

          ch.chatHistory.push(messageData);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();

          io.to(`channel:${ch.id}`).emit('newMessage', messageData);
          socket.emit('chat:moderation-state', getUserModerationState(actorKey, ch.id));
          recordChatMessageTimestamp(false);
          broadcastAnalyticsUpdate(io);
          onHumanChatMessage({
            io,
            socket,
            channelId: ch.id,
            actorKey,
            username: authorName,
            text: cleanText,
            isBot: false,
          });
        }
      )
    );

    socket.on(
      'ui:friction',
      safeHandler(
        async (payload: {
          channelId?: string;
          screen?: string;
          intent?: string;
          dropOffStep?: string;
          resolution?: string;
          triggerType?: 'failed_tap' | 'abandoned_setup' | 'rage_click' | 'help_query' | 'stream_error';
        } = {}) => {
          const targetId =
            payload.channelId && channels.has(payload.channelId)
              ? payload.channelId
              : socket.data.activeChannelId || defaultChannelId;
          const validTypes = [
            'failed_tap',
            'abandoned_setup',
            'rage_click',
            'help_query',
            'stream_error',
          ] as const;
          const triggerType = validTypes.includes(payload.triggerType as any)
            ? (payload.triggerType as (typeof validTypes)[number])
            : 'failed_tap';
          triggerUxTipAndLog({
            socket,
            channelId: targetId,
            screen: String(payload.screen || 'stage').slice(0, 60),
            intent: String(payload.intent || 'navigation').slice(0, 80),
            dropOffStep: String(payload.dropOffStep || 'unknown').slice(0, 80),
            resolution: String(payload.resolution || 'inline_tip_shown').slice(0, 140),
            triggerType,
          });
        }
      )
    );

    socket.on(
      'chat:typing',
      ({
        channelId,
        isTyping,
        senderRole,
      }: { channelId?: string; isTyping?: boolean; senderRole?: string } = {}) => {
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (!ch) return;
        const isBroadcaster = senderRole === 'broadcaster' || ch.broadcasterId === socket.id;
        socket.to(`channel:${targetId}`).emit('chat:typing', {
          channelId: targetId,
          senderId: socket.id,
          username: isBroadcaster ? `${ch.hostName} (Host)` : socket.data.username,
          isTyping: Boolean(isTyping),
        });
      }
    );

    socket.on(
      'chat:pin',
      safeHandler(async ({ channelId, messageId }: { channelId?: string; messageId?: string | null } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Log in and create a profile to pin messages.',
          });
          return;
        }
        const targetId =
          channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (!ch) return;
        const canPin =
          ch.broadcasterId === socket.id ||
          (ch.hostProfileId && ch.hostProfileId === socket.data.userId) ||
          isSocketAdmin();
        if (!canPin) {
          socket.emit('serverError', { message: 'Only the channel host or an admin can pin messages.' });
          return;
        }
        ch.pinnedMessage = messageId ? ch.chatHistory.find(m => m.id === messageId) || null : null;
        io.to(`channel:${ch.id}`).emit('channel:pinned', {
          channelId: ch.id,
          pinnedMessage: ch.pinnedMessage,
        });
      })
    );

    socket.on(
      'sendEmoji',
      safeHandler(async ({ emoji, channelId }: { emoji?: string; channelId?: string } = {}) => {
        if (!emoji) return;
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch) {
          ch.reactionCount++;
          io.emit('channel:updated', serializeChannel(ch));
        }
        io.to(`channel:${targetId}`).emit('newEmoji', {
          emoji: String(emoji).slice(0, 8),
          channelId: targetId,
          reactionCount: ch?.reactionCount ?? 1,
          id: Math.random().toString(36).slice(2, 11),
        });
      })
    );

    socket.on(
      'createPoll',
      safeHandler(
        async ({
          question,
          options,
          channelId,
        }: { question?: string; options?: string[]; channelId?: string } = {}) => {
          if (!hasCreatorProfile()) {
            socket.emit('auth:required', {
              requestedRole: 'broadcaster',
              message: 'Log in and create a profile to launch live polls.',
            });
            return;
          }
          const cleanQuestion = String(question || '').trim().slice(0, 160);
          const cleanOptions = Array.isArray(options)
            ? Array.from(
                new Set(
                  options
                    .map(opt => String(opt || '').trim().slice(0, 80))
                    .filter(Boolean)
                )
              ).slice(0, 6)
            : [];
          if (!cleanQuestion || cleanOptions.length < 2) {
            socket.emit('serverError', {
              message: 'Enter a poll question and at least 2 distinct options.',
            });
            return;
          }
          const targetId =
            channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
          const ch = channels.get(targetId);
          if (ch && canManageChannelEngagement(ch)) {
            ch.pollVoters.clear();
            ch.activePoll = {
              id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              question: cleanQuestion,
              options: cleanOptions.map(text => ({ text, votes: 0 })),
              totalVotes: 0,
              createdAt: new Date().toISOString(),
              createdBy: socket.data.username || ch.hostName || 'Host',
            };
            io.to(`channel:${ch.id}`).emit('newPoll', {
              channelId: ch.id,
              poll: ch.activePoll,
            });
            io.emit('channel:updated', serializeChannel(ch));
            const sysMsg: ChatMessage = {
              id: `poll-${Date.now()}`,
              channelId: ch.id,
              senderId: 'system',
              senderProfileId: 'system',
              senderAvatarColor: '#6366f1',
              username: 'SYSTEM',
              text: `New poll started: "${ch.activePoll.question}"`,
              type: 'system',
              timestamp: new Date().toISOString(),
            };
            ch.chatHistory.push(sysMsg);
            if (ch.chatHistory.length > 50) ch.chatHistory.shift();
            io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
            onPollCreated(io, ch.id);
          }
        }
      )
    );

    socket.on(
      'submitVote',
      safeHandler(async ({ optionIndex, channelId }: { optionIndex?: number; channelId?: string } = {}) => {
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (
          !ch?.activePoll ||
          typeof optionIndex !== 'number' ||
          !Number.isInteger(optionIndex) ||
          optionIndex < 0 ||
          optionIndex >= ch.activePoll.options.length
        ) {
          return;
        }
        const voterKey = getVoterKeyForSocket(socket);
        const previousIndex = ch.pollVoters.get(voterKey);
        if (previousIndex === optionIndex) {
          socket.emit('poll:voted', {
            channelId: ch.id,
            pollId: ch.activePoll.id,
            optionIndex,
          });
          return;
        }
        if (typeof previousIndex === 'number' && ch.activePoll.options[previousIndex]) {
          ch.activePoll.options[previousIndex].votes = Math.max(
            0,
            ch.activePoll.options[previousIndex].votes - 1
          );
        }
        ch.pollVoters.set(voterKey, optionIndex);
        ch.activePoll.options[optionIndex].votes += 1;
        ch.activePoll.totalVotes = ch.activePoll.options.reduce((sum, opt) => sum + opt.votes, 0);

        io.to(`channel:${ch.id}`).emit('updateVotes', {
          channelId: ch.id,
          poll: ch.activePoll,
        });
        socket.emit('poll:voted', {
          channelId: ch.id,
          pollId: ch.activePoll.id,
          optionIndex,
        });
      })
    );

    socket.on(
      'closePoll',
      safeHandler(async ({ channelId }: { channelId?: string } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Log in and create a profile to close polls.',
          });
          return;
        }
        const targetId =
          channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch && ch.activePoll && canManageChannelEngagement(ch)) {
          const finalPoll = ch.activePoll;
          ch.activePoll = null;
          ch.pollVoters.clear();
          io.to(`channel:${ch.id}`).emit('pollClosed', {
            channelId: ch.id,
            finalPoll,
          });
          io.emit('channel:updated', serializeChannel(ch));
          const sysMsg: ChatMessage = {
            id: `poll-end-${Date.now()}`,
            channelId: ch.id,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#6366f1',
            username: 'SYSTEM',
            text: `Poll closed: "${finalPoll.question}" (${finalPoll.totalVotes} total votes).`,
            type: 'system',
            timestamp: new Date().toISOString(),
          };
          ch.chatHistory.push(sysMsg);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();
          io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        }
      })
    );

    // Live Q&A Question Submission, Upvoting & Moderation
    socket.on(
      'qa:submit',
      safeHandler(
        async ({
          text,
          anonymous,
          channelId,
          clientId,
        }: {
          text?: string;
          anonymous?: boolean;
          channelId?: string;
          clientId?: string;
        } = {}) => {
          const cleanText = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
          if (cleanText.length < 5) {
            socket.emit('serverError', {
              message: 'Please enter a question with at least 5 characters.',
            });
            return;
          }
          const targetId =
            channelId && channels.has(channelId)
              ? channelId
              : socket.data.activeChannelId || defaultChannelId;
          const ch = channels.get(targetId);
          if (!ch) return;

          const safeClientId =
            typeof clientId === 'string' && /^qa-[a-zA-Z0-9_-]{6,64}$/.test(clientId.trim())
              ? clientId.trim()
              : `qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

          // Idempotent guard against duplicate retries
          if (ch.qaQuestions.some(q => q.id === safeClientId)) {
            return;
          }

          const now = Date.now();
          const lastSubmit = Number(socket.data.lastQaSubmitAt || 0);
          if (!hasCreatorProfile() && now - lastSubmit < 5000) {
            const waitSec = Math.max(1, Math.ceil((5000 - (now - lastSubmit)) / 1000));
            socket.emit('serverError', {
              message: `Please wait ${waitSec}s before submitting another question.`,
            });
            return;
          }
          socket.data.lastQaSubmitAt = now;

          const isAnon = Boolean(anonymous);
          const voterKey = getVoterKeyForSocket(socket);
          const record: QAQuestionRecord = {
            id: safeClientId,
            channelId: ch.id,
            authorId: socket.id,
            authorProfileId: isAnon ? 'anonymous' : socket.data.userId || socket.id,
            authorName: isAnon ? 'Anonymous' : socket.data.username || 'Viewer',
            authorAvatarColor: isAnon ? '#475569' : socket.data.avatarColor || '#64748b',
            anonymous: isAnon,
            text: cleanText,
            upvotes: 1,
            status: 'open',
            pinned: false,
            createdAt: new Date(now).toISOString(),
            answeredAt: null,
            answeredBy: null,
            upvoterKeys: new Set([voterKey]),
          };

          ch.qaQuestions.unshift(record);
          if (ch.qaQuestions.length > 100) {
            const evictIdx = [...ch.qaQuestions]
              .reverse()
              .findIndex(q => !q.pinned && q.status === 'answered');
            if (evictIdx !== -1) {
              ch.qaQuestions.splice(ch.qaQuestions.length - 1 - evictIdx, 1);
            } else {
              const fallbackIdx = [...ch.qaQuestions].reverse().findIndex(q => !q.pinned);
              if (fallbackIdx !== -1) {
                ch.qaQuestions.splice(ch.qaQuestions.length - 1 - fallbackIdx, 1);
              }
            }
          }

          io.to(`channel:${ch.id}`).emit('qa:created', {
            channelId: ch.id,
            question: serializeQAQuestion(record),
          });
          socket.emit('qa:upvote-state', {
            channelId: ch.id,
            questionId: record.id,
            upvoted: true,
          });
        }
      )
    );

    socket.on(
      'qa:upvote',
      safeHandler(async ({ questionId, channelId }: { questionId?: string; channelId?: string } = {}) => {
        if (!questionId) return;
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (!ch) return;
        const q = ch.qaQuestions.find(item => item.id === questionId);
        if (!q) return;

        const voterKey = getVoterKeyForSocket(socket);
        let upvoted: boolean;
        if (q.upvoterKeys.has(voterKey)) {
          q.upvoterKeys.delete(voterKey);
          upvoted = false;
        } else {
          q.upvoterKeys.add(voterKey);
          upvoted = true;
        }
        q.upvotes = q.upvoterKeys.size;

        io.to(`channel:${ch.id}`).emit('qa:updated', {
          channelId: ch.id,
          question: serializeQAQuestion(q),
        });
        socket.emit('qa:upvote-state', {
          channelId: ch.id,
          questionId: q.id,
          upvoted,
        });
      })
    );

    socket.on(
      'qa:moderate',
      safeHandler(
        async ({
          questionId,
          action,
          channelId,
        }: { questionId?: string; action?: QAModerationAction; channelId?: string } = {}) => {
          if (!questionId || !action) return;
          const targetId =
            channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
          const ch = channels.get(targetId);
          if (!ch) return;
          const idx = ch.qaQuestions.findIndex(item => item.id === questionId);
          if (idx === -1) return;
          const q = ch.qaQuestions[idx];

          const isAuthor =
            q.authorId === socket.id ||
            (Boolean(socket.data.userId) && q.authorProfileId === socket.data.userId);
          const canModerate = hasCreatorProfile() && canManageChannelEngagement(ch);

          if (action === 'delete' && (canModerate || (isAuthor && q.status === 'open'))) {
            ch.qaQuestions.splice(idx, 1);
            io.to(`channel:${ch.id}`).emit('qa:deleted', {
              channelId: ch.id,
              questionId: q.id,
            });
            return;
          }

          if (!canModerate) {
            socket.emit('serverError', {
              message: 'Only the channel host or an admin can moderate Q&A questions.',
            });
            return;
          }

          if (action === 'pin') {
            ch.qaQuestions.forEach(item => {
              item.pinned = item.id === q.id;
            });
            q.status = 'open';
            q.answeredAt = null;
            q.answeredBy = null;
            io.to(`channel:${ch.id}`).emit('qa:sync', {
              channelId: ch.id,
              questions: ch.qaQuestions.map(serializeQAQuestion),
            });
          } else if (action === 'unpin') {
            q.pinned = false;
            io.to(`channel:${ch.id}`).emit('qa:updated', {
              channelId: ch.id,
              question: serializeQAQuestion(q),
            });
          } else if (action === 'answer') {
            q.status = 'answered';
            q.pinned = false;
            q.answeredAt = new Date().toISOString();
            q.answeredBy = socket.data.username || ch.hostName || 'Host';
            io.to(`channel:${ch.id}`).emit('qa:updated', {
              channelId: ch.id,
              question: serializeQAQuestion(q),
            });
          } else if (action === 'reopen') {
            q.status = 'open';
            q.answeredAt = null;
            q.answeredBy = null;
            io.to(`channel:${ch.id}`).emit('qa:updated', {
              channelId: ch.id,
              question: serializeQAQuestion(q),
            });
          }
        }
      )
    );

    socket.on(
      'adminAction',
      safeHandler(async ({ action, targetId }: { action?: string; targetId?: string } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'admin',
            message: 'Log in and create a profile to perform Admin actions.',
          });
          return;
        }
        if (!isSocketAdmin()) {
          socket.emit('serverError', {
            message: 'Only platform administrators can perform moderation actions.',
          });
          return;
        }
        if (!targetId) return;
        const targetSocket = io.sockets.sockets.get(targetId);
        const targetName = targetSocket?.data?.username || targetId;

        if (action === 'kick') {
          if (targetSocket && targetSocket.id !== socket.id) {
            targetSocket.emit('serverError', {
              message: 'You were removed from the broadcast by an administrator.',
            });
            targetSocket.disconnect(true);
          }
          const activeChId = socket.data.activeChannelId || defaultChannelId;
          io.to(`channel:${activeChId}`).emit('newMessage', {
            id: `admin-${Date.now()}`,
            channelId: activeChId,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#6366f1',
            username: 'SYSTEM',
            text: `${targetName} was removed from the platform by an admin.`,
            type: 'system',
            timestamp: new Date().toISOString(),
          });
        } else if (action === 'promote') {
          if (targetSocket) {
            targetSocket.data.role = 'broadcaster';
            targetSocket.emit('role:updated', { role: 'broadcaster' });
          }
          const activeChId = socket.data.activeChannelId || defaultChannelId;
          io.to(`channel:${activeChId}`).emit('newMessage', {
            id: `admin-${Date.now()}`,
            channelId: activeChId,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#6366f1',
            username: 'SYSTEM',
            text: `${targetName} was promoted to Broadcaster tier.`,
            type: 'system',
            timestamp: new Date().toISOString(),
          });
        }
        broadcastPlatformUsers(io);
        broadcastAnalyticsUpdate(io);
      })
    );

    socket.on('disconnect', () => {
      const activeId = socket.data.activeChannelId;
      if (activeId) {
        const activeCh = channels.get(activeId);
        if (activeCh) {
          activeCh.viewerIds.delete(socket.id);
          emitChannelPresence(io, activeId);
        }
      }

      for (const ch of channels.values()) {
        if (ch.guests.delete(socket.id)) {
          io.to(`channel:${ch.id}`).emit('guest:left', { channelId: ch.id, guestId: socket.id });
          io.emit('channel:updated', serializeChannel(ch));
        }
      }

      const bcId = socket.data.broadcasterChannelId;
      if (bcId) {
        const ch = channels.get(bcId);
        if (ch && ch.broadcasterId === socket.id) {
          stopSocketBroadcastIfAny();
          const sysMsg: ChatMessage = {
            id: `sys-${Date.now()}`,
            channelId: ch.id,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#6366f1',
            username: 'SYSTEM',
            text: `The broadcaster disconnected. ${ch.name} stream has ended.`,
            type: 'system',
            timestamp: new Date().toISOString(),
          };
          ch.chatHistory.push(sysMsg);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();
          io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        }
      }

      for (const ch of channels.values()) {
        if (ch.isLive && ch.broadcasterId && ch.broadcasterId !== socket.id) {
          io.to(ch.broadcasterId).emit('viewer-left', { viewerId: socket.id });
        }
      }
      broadcastChannelsSync(io);
      broadcastPlatformUsers(io);
      broadcastAnalyticsUpdate(io);
    });
  });
}
