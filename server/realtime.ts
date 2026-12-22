import type { Server } from 'socket.io';
import type { PublicUserProfile, TelemetrySample } from './types';
import {
  channels,
  getAllSerializedChannels,
  serializePublicProfile,
  usersById,
} from './store';
import { getBotParticipantsForChannel } from './botOrchestrator';

export const serverStartedAt = Date.now();
export const viewershipHistory: TelemetrySample[] = [];
let messageTimestamps: number[] = [];

export function recordChatMessageTimestamp(isBot = false) {
  if (isBot) return;
  messageTimestamps.push(Date.now());
}

export function cleanMessageTimestamps() {
  const now = Date.now();
  messageTimestamps = messageTimestamps.filter(t => now - t < 60000);
}

export function buildSocketPublicProfile(sock: any): PublicUserProfile {
  const chId = sock.data?.activeChannelId || 'main-stage';
  const ch = channels.get(chId);
  const registeredUser = sock.data?.userId ? usersById.get(sock.data.userId) : undefined;
  if (registeredUser) {
    return serializePublicProfile(
      registeredUser,
      sock.data?.role || 'viewer',
      chId,
      ch?.name || chId
    );
  }
  return {
    id: sock.id,
    displayName: sock.data?.username || 'Guest',
    role: sock.data?.role || 'viewer',
    isRegistered: false,
    tagline: sock.data?.role === 'viewer' ? 'Live Stage Listener' : 'Connected Participant',
    bio: `Active participant tuned into ${ch?.name || 'Main Channel'}.`,
    favoriteTopic: ch?.topic || '#Podcasts',
    avatarColor: sock.data?.avatarColor || '#64748b',
    links: {},
    createdAt: sock.data?.connectedAt || new Date().toISOString(),
    activeChannelId: chId,
    activeChannelName: ch?.name || chId,
  };
}

export function getChannelParticipants(io: Server, channelId: string) {
  const participants: {
    id: string;
    profileId: string;
    username: string;
    isHost: boolean;
    role: string;
    avatarColor: string;
    tagline: string;
    isRegistered: boolean;
    isBot?: boolean;
    botRole?: 'npc_admin' | 'npc_user' | 'npc_mod' | 'npc_ux';
  }[] = [];
  const ch = channels.get(channelId);
  if (!ch) return participants;
  for (const sock of io.sockets.sockets.values()) {
    if (sock.data?.activeChannelId === channelId || sock.data?.broadcasterChannelId === channelId) {
      const prof = buildSocketPublicProfile(sock);
      participants.push({
        id: sock.id,
        profileId: prof.id,
        username: prof.displayName,
        isHost: ch.broadcasterId === sock.id,
        role: sock.data.role || 'viewer',
        avatarColor: prof.avatarColor,
        tagline: prof.tagline,
        isRegistered: prof.isRegistered,
        isBot: false,
      });
    }
  }
  // Append enabled room bots (marked isBot: true; never counted in realTimeViewers or viewerIds)
  for (const bot of getBotParticipantsForChannel(channelId)) {
    participants.push(bot);
  }
  return participants;
}

export function getConnectedUsersSnapshot(io: Server) {
  const users: {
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
  }[] = [];
  for (const sock of io.sockets.sockets.values()) {
    const chId = sock.data?.activeChannelId || 'main-stage';
    const ch = channels.get(chId);
    const prof = buildSocketPublicProfile(sock);
    users.push({
      id: sock.id,
      profileId: prof.id,
      username: prof.displayName,
      role: sock.data?.role || 'viewer',
      avatarColor: prof.avatarColor,
      tagline: prof.tagline,
      isRegistered: prof.isRegistered,
      activeChannelId: chId,
      activeChannelName: ch?.name || chId,
      broadcasterChannelId: sock.data?.broadcasterChannelId || null,
      connectedAt: sock.data?.connectedAt || new Date().toISOString(),
    });
  }
  return users;
}

export function getPrimaryStreamState() {
  const all = Array.from(channels.values());
  const liveChannel =
    all.find(ch => ch.isLive && Boolean(ch.broadcasterId)) || all.find(ch => ch.isLive);
  if (!liveChannel) {
    return { isLive: false, broadcasterId: null, startTime: null, channelId: null };
  }
  return {
    isLive: true,
    broadcasterId: liveChannel.broadcasterId,
    startTime: liveChannel.startTime,
    channelId: liveChannel.id,
  };
}

export function broadcastChannelsSync(io: Server) {
  io.emit('channels:sync', getAllSerializedChannels());
}

export function broadcastPlatformUsers(io: Server) {
  io.emit('platform:users', getConnectedUsersSnapshot(io));
}

export function emitChannelPresence(io: Server, channelId: string) {
  io.to(`channel:${channelId}`).emit('channel:presence', {
    channelId,
    participants: getChannelParticipants(io, channelId),
    viewerCount: channels.get(channelId)?.viewerIds.size || 0,
  });
}

export function recordTelemetrySample(io: Server): TelemetrySample {
  cleanMessageTimestamps();
  const liveChannels = Array.from(channels.values()).filter(ch => ch.isLive);
  const activeBroadcasterSockets = liveChannels.filter(ch => Boolean(ch.broadcasterId)).length;
  const connectedTotal = io.sockets.sockets.size;
  const realTimeViewers = Math.max(0, connectedTotal - activeBroadcasterSockets);
  const sample: TelemetrySample = {
    timestamp: new Date().toISOString(),
    viewers: realTimeViewers,
    activeStreams: liveChannels.length,
    chatVelocity: messageTimestamps.length,
  };
  viewershipHistory.push(sample);
  if (viewershipHistory.length > 20) {
    viewershipHistory.shift();
  }
  return sample;
}

export function buildPlatformAnalyticsPayload(io: Server) {
  cleanMessageTimestamps();
  const liveChannels = Array.from(channels.values()).filter(ch => ch.isLive);
  const activeBroadcasterSockets = liveChannels.filter(ch => Boolean(ch.broadcasterId)).length;
  const connectedUsers = getConnectedUsersSnapshot(io);
  const realTimeViewers = Math.max(0, connectedUsers.length - activeBroadcasterSockets);
  const memUsageMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  const platformHealth =
    memUsageMb > 1024
      ? 'Elevated Load'
      : connectedUsers.length > 0 || liveChannels.length > 0
      ? 'Healthy'
      : 'Ready';

  return {
    realTimeViewers,
    totalConnections: connectedUsers.length,
    activeStreams: liveChannels.length,
    totalChannels: channels.size,
    chatVelocity: messageTimestamps.length,
    platformHealth,
    uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
    viewershipHistory:
      viewershipHistory.length > 0
        ? viewershipHistory
        : [
            {
              timestamp: new Date().toISOString(),
              viewers: realTimeViewers,
              activeStreams: liveChannels.length,
              chatVelocity: messageTimestamps.length,
            },
          ],
    connectedUsers,
    channels: getAllSerializedChannels(),
  };
}

export function broadcastAnalyticsUpdate(io: Server) {
  recordTelemetrySample(io);
  const payload = buildPlatformAnalyticsPayload(io);
  for (const sock of io.sockets.sockets.values()) {
    if (sock.data?.authenticated && sock.data?.profileCompleted) {
      sock.emit('analytics:update', payload);
    }
  }
}
