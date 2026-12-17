import type { Server, Socket } from 'socket.io';
import type { ChannelGuest, ChatMessage } from '../types';
import {
  channels,
  createChannelRecord,
  getAllSerializedChannels,
  getAuthenticatedUserFromToken,
  persistChannels,
  podcastEpisodes,
  recordCompletedBroadcastSession,
  resolveAuthenticatedUserAsync,
  sanitizeGoogleChatSpace,
  serializeChannel,
} from '../store';
import { parseCookieHeader, SESSION_COOKIE_NAME } from '../security';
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
        ch.isLive = false;
        ch.broadcasterId = null;
        ch.startTime = null;
        ch.peakViewers = 0;
        ch.activePoll = null;
        if (ch.slotType === 'main') {
          ch.hostName = '';
          ch.hostProfileId = null;
        }
        socket.data.broadcasterChannelId = null;
        io.emit('channel:updated', serializeChannel(ch));
        io.to(`channel:${ch.id}`).emit('pollClosed', { channelId: ch.id });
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
      });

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
        if (socket.data.activeChannelId) emitChannelPresence(io, socket.data.activeChannelId);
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
        if (socket.data.activeChannelId) emitChannelPresence(io, socket.data.activeChannelId);
        broadcastPlatformUsers(io);
        broadcastAnalyticsUpdate(io);
      })
    );

    socket.on(
      'channel:join',
      safeHandler(async ({ channelId }: { channelId?: string } = {}) => {
        if (!channelId || !channels.has(channelId)) return;
        joinChannelRoom(channelId);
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
            oldCh.isLive = false;
            oldCh.broadcasterId = null;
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
        let googleChatSpaceUpdated = false;
        if (payload.googleChatSpace !== undefined) {
          if (payload.googleChatSpace === null) {
            ch.googleChatSpace = null;
            googleChatSpaceUpdated = true;
          } else {
            const sanitizedSpace = sanitizeGoogleChatSpace(payload.googleChatSpace);
            if (!sanitizedSpace) {
              socket.emit('serverError', {
                message: 'Invalid Google Chat space reference.',
              });
              return;
            }
            ch.googleChatSpace = sanitizedSpace;
            googleChatSpaceUpdated = true;
          }
        }

        if (ch.slotType === 'custom' || googleChatSpaceUpdated) persistChannels();
        broadcastChannelsSync(io);
        io.emit('channel:updated', serializeChannel(ch));
      })
    );

    socket.on(
      'channel:cue-podcast',
      safeHandler(async ({ channelId, episodeId }: { channelId?: string; episodeId?: string } = {}) => {
        if (!hasCreatorProfile()) {
          socket.emit('auth:required', {
            requestedRole: 'broadcaster',
            message: 'Log in and create a profile to cue podcast episodes onto a broadcast channel.',
          });
          return;
        }
        const ep = podcastEpisodes.find(item => item.id === episodeId);
        if (!ep) return;
        const chId =
          channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(chId);
        if (!ch) return;
        if (ch.broadcasterId && ch.broadcasterId !== socket.id) return;

        ch.topic = ep.topic;
        ch.scene = `Audio Channel: ${ep.showName} #${ep.episodeNumber}`;
        ch.lowerThird = {
          enabled: true,
          text: `Podcast Replay: ${ep.title} (${ep.host})`,
        };

        if (ch.slotType === 'custom') persistChannels();

        const sysMsg: ChatMessage = {
          id: `podcue-${Date.now()}`,
          channelId: ch.id,
          senderId: 'system',
          senderProfileId: 'system',
          senderAvatarColor: '#6366f1',
          username: 'SYSTEM',
          text: `Audio Channel cued: "${ep.title}" (${ep.showName} #${ep.episodeNumber}).`,
          type: 'system',
          timestamp: new Date().toISOString(),
        };
        ch.chatHistory.push(sysMsg);
        if (ch.chatHistory.length > 50) ch.chatHistory.shift();

        broadcastChannelsSync(io);
        io.emit('channel:updated', serializeChannel(ch));
        io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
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

          const isBroadcaster = senderRole === 'broadcaster' || ch.broadcasterId === socket.id;
          const hostLabel = ch.hostName || socket.data.username || 'Host';
          const authorName = isBroadcaster ? `${hostLabel} (Host)` : socket.data.username;
          const type: 'broadcaster' | 'viewer' = isBroadcaster ? 'broadcaster' : 'viewer';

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
          };

          ch.chatHistory.push(messageData);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();

          io.to(`channel:${ch.id}`).emit('newMessage', messageData);
          recordChatMessageTimestamp();
          broadcastAnalyticsUpdate(io);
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
          if (!question || !Array.isArray(options) || options.length < 2) return;
          const targetId =
            channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
          const ch = channels.get(targetId);
          const canManagePoll =
            ch &&
            (ch.broadcasterId === socket.id ||
              (!ch.broadcasterId &&
                (ch.hostProfileId === socket.data.userId || ch.slotType === 'main' || isSocketAdmin())) ||
              isSocketAdmin());
          if (ch && canManagePoll) {
            ch.activePoll = {
              question: String(question).trim().slice(0, 140),
              options: options.slice(0, 6).map(opt => ({ text: String(opt).trim().slice(0, 80), votes: 0 })),
              totalVotes: 0,
            };
            io.to(`channel:${ch.id}`).emit('newPoll', ch.activePoll);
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
          ch?.activePoll &&
          typeof optionIndex === 'number' &&
          optionIndex >= 0 &&
          optionIndex < ch.activePoll.options.length
        ) {
          ch.activePoll.options[optionIndex].votes++;
          ch.activePoll.totalVotes++;
          io.to(`channel:${ch.id}`).emit('updateVotes', ch.activePoll);
        }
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
        const canClosePoll =
          ch &&
          (ch.broadcasterId === socket.id ||
            (!ch.broadcasterId &&
              (ch.hostProfileId === socket.data.userId || ch.slotType === 'main' || isSocketAdmin())) ||
            isSocketAdmin());
        if (ch && canClosePoll) {
          ch.activePoll = null;
          io.to(`channel:${ch.id}`).emit('pollClosed', { channelId: ch.id });
          const sysMsg: ChatMessage = {
            id: `poll-end-${Date.now()}`,
            channelId: ch.id,
            senderId: 'system',
            senderProfileId: 'system',
            senderAvatarColor: '#6366f1',
            username: 'SYSTEM',
            text: 'The poll has been closed.',
            type: 'system',
            timestamp: new Date().toISOString(),
          };
          ch.chatHistory.push(sysMsg);
          if (ch.chatHistory.length > 50) ch.chatHistory.shift();
          io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        }
      })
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
