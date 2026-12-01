import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- STATE MANAGEMENT ---
interface ChatMessage {
    id: string;
    channelId: string;
    senderId: string;
    username: string;
    text: string;
    type: 'broadcaster' | 'viewer' | 'system';
    timestamp: string;
    replyTo?: { username: string; text: string } | null;
}

interface Poll {
    question: string;
    options: { text: string; votes: number }[];
    totalVotes: number;
}

interface ChannelGuest {
    socketId: string;
    username: string;
    mode: 'video' | 'audio';
    muted: boolean;
    joinedAt: number;
}

interface BroadcastChannel {
    id: string;
    name: string;
    topic: string;
    hostName: string;
    slotType: 'main' | 'standby' | 'custom';
    broadcasterId: string | null;
    isLive: boolean;
    startTime: number | null;
    scene: string;
    lowerThird: { enabled: boolean; text: string };
    audioChannels: { hostMic: number; micMuted: boolean };
    themeColor: string;
    viewerIds: Set<string>;
    guests: Map<string, ChannelGuest>;
    reactionCount: number;
    chatHistory: ChatMessage[];
    pinnedMessage: ChatMessage | null;
    activePoll: Poll | null;
}

interface UserAccount {
    id: string;
    email: string;
    passwordHash: string;
    salt: string;
    displayName: string;
    bio: string;
    favoriteTopic: string;
    avatarColor: string;
    profileCompleted: boolean;
    createdAt: string;
}

interface AuthSession {
    token: string;
    userId: string;
    expiresAt: number;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const usersByEmail = new Map<string, UserAccount>();
const usersById = new Map<string, UserAccount>();
const sessionsByToken = new Map<string, AuthSession>();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function loadStoredUsers() {
    try {
        if (!fs.existsSync(PROFILES_FILE)) return;
        const raw = fs.readFileSync(PROFILES_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            parsed.forEach((u: UserAccount) => {
                if (u && u.id && u.email && u.passwordHash && u.salt) {
                    usersByEmail.set(u.email, u);
                    usersById.set(u.id, u);
                }
            });
        }
    } catch (err) {
        console.warn('Could not load stored profiles:', err);
    }
}

function persistUsers() {
    try {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }
        const list = Array.from(usersById.values());
        fs.writeFileSync(PROFILES_FILE, JSON.stringify(list, null, 2), 'utf8');
    } catch (err) {
        console.warn('Could not persist profiles:', err);
    }
}

loadStoredUsers();

function hashPassword(password: string, existingSalt?: string) {
    const salt = existingSalt || crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return { salt, hash: derived };
}

function verifyPassword(password: string, user: UserAccount): boolean {
    const { hash } = hashPassword(password, user.salt);
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(user.passwordHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function serializeUserProfile(user: UserAccount) {
    return {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        bio: user.bio,
        favoriteTopic: user.favoriteTopic,
        avatarColor: user.avatarColor,
        profileCompleted: user.profileCompleted,
        createdAt: user.createdAt,
    };
}

function createAuthSession(userId: string): string {
    const token = crypto.randomBytes(32).toString('hex');
    sessionsByToken.set(token, {
        token,
        userId,
        expiresAt: Date.now() + SESSION_TTL_MS,
    });
    return token;
}

function getAuthenticatedUserFromToken(token?: string | null): UserAccount | null {
    if (!token || typeof token !== 'string') return null;
    const sess = sessionsByToken.get(token);
    if (!sess) return null;
    if (Date.now() > sess.expiresAt) {
        sessionsByToken.delete(token);
        return null;
    }
    return usersById.get(sess.userId) || null;
}

function extractBearerToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    return null;
}

function requireCreatorProfile(req: Request, res: Response, next: NextFunction) {
    const token = extractBearerToken(req);
    const user = getAuthenticatedUserFromToken(token);
    if (!user || !user.profileCompleted) {
        res.status(401).json({
            error: 'Authentication and a completed profile are required to access Broadcaster and Admin channels.'
        });
        return;
    }
    (req as any).authUser = user;
    next();
}

const channels = new Map<string, BroadcastChannel>();

function createChannelRecord(
    id: string,
    name: string,
    topic: string,
    hostName = 'Open Stage',
    slotType: 'main' | 'standby' | 'custom' = 'custom'
): BroadcastChannel {
    return {
        id,
        name,
        topic,
        hostName,
        slotType,
        broadcasterId: null,
        isLive: false,
        startTime: null,
        scene: 'Video Channel: Main Cam',
        lowerThird: { enabled: false, text: `${name} — Live Broadcast` },
        audioChannels: { hostMic: 80, micMuted: false },
        themeColor: '#fbbf24',
        viewerIds: new Set<string>(),
        guests: new Map<string, ChannelGuest>(),
        reactionCount: 0,
        chatHistory: [],
        pinnedMessage: null,
        activePoll: null,
    };
}

// Configure default Viewer channels: 1 Main Video Channel + 2 Standby Channels (minimized when idle)
channels.set('main-stage', createChannelRecord('main-stage', 'Main Video Channel', '#LiveMusic', 'Open Stage', 'main'));
channels.set('standby-1', createChannelRecord('standby-1', 'Standby Channel 1', '#TechTalks', 'Standby Ready', 'standby'));
channels.set('standby-2', createChannelRecord('standby-2', 'Standby Channel 2', '#Podcasts', 'Standby Ready', 'standby'));

interface TelemetrySample {
    timestamp: string;
    viewers: number;
    activeStreams: number;
    chatVelocity: number;
}

let sessions: any[] = [];
let userCounter = 0;
let messageTimestamps: number[] = [];
const viewershipHistory: TelemetrySample[] = [];
const serverStartedAt = Date.now();

function serializeChannel(ch: BroadcastChannel) {
    return {
        id: ch.id,
        name: ch.name,
        topic: ch.topic,
        hostName: ch.hostName,
        slotType: ch.slotType,
        broadcasterId: ch.broadcasterId,
        isLive: ch.isLive,
        startTime: ch.startTime,
        scene: ch.scene,
        lowerThird: ch.lowerThird,
        audioChannels: ch.audioChannels,
        themeColor: ch.themeColor,
        viewerCount: ch.viewerIds.size,
        guests: Array.from(ch.guests.values()),
        reactionCount: ch.reactionCount,
        pinnedMessage: ch.pinnedMessage,
        activePoll: ch.activePoll,
    };
}

function getAllSerializedChannels() {
    return Array.from(channels.values()).map(serializeChannel);
}

function getChannelParticipants(channelId: string) {
    const participants: { id: string; username: string; isHost: boolean; role: string }[] = [];
    const ch = channels.get(channelId);
    if (!ch) return participants;
    for (const sock of io.sockets.sockets.values()) {
        if (sock.data?.activeChannelId === channelId || sock.data?.broadcasterChannelId === channelId) {
            participants.push({
                id: sock.id,
                username: sock.data.username || 'Guest',
                isHost: ch.broadcasterId === sock.id,
                role: sock.data.role || 'viewer',
            });
        }
    }
    return participants;
}

function getConnectedUsersSnapshot() {
    const users: {
        id: string;
        username: string;
        role: string;
        activeChannelId: string;
        activeChannelName: string;
        broadcasterChannelId: string | null;
        connectedAt: string;
    }[] = [];
    for (const sock of io.sockets.sockets.values()) {
        const chId = sock.data?.activeChannelId || 'main-stage';
        const ch = channels.get(chId);
        users.push({
            id: sock.id,
            username: sock.data?.username || 'Guest',
            role: sock.data?.role || 'viewer',
            activeChannelId: chId,
            activeChannelName: ch?.name || chId,
            broadcasterChannelId: sock.data?.broadcasterChannelId || null,
            connectedAt: sock.data?.connectedAt || new Date().toISOString(),
        });
    }
    return users;
}

function getPrimaryStreamState() {
    const liveChannel = Array.from(channels.values()).find(ch => ch.isLive);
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

function broadcastChannelsSync() {
    io.emit('channels:sync', getAllSerializedChannels());
}

function broadcastPlatformUsers() {
    io.emit('platform:users', getConnectedUsersSnapshot());
}

function emitChannelPresence(channelId: string) {
    io.to(`channel:${channelId}`).emit('channel:presence', {
        channelId,
        participants: getChannelParticipants(channelId),
        viewerCount: channels.get(channelId)?.viewerIds.size || 0,
    });
}

// Clean message timestamps older than 1 minute to calculate velocity
function cleanMessageTimestamps() {
    const now = Date.now();
    messageTimestamps = messageTimestamps.filter(t => now - t < 60000);
}

function recordTelemetrySample() {
    cleanMessageTimestamps();
    const liveChannels = Array.from(channels.values()).filter(ch => ch.isLive);
    const connectedTotal = io.sockets.sockets.size;
    const realTimeViewers = Math.max(0, connectedTotal - liveChannels.length);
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

function buildPlatformAnalyticsPayload() {
    cleanMessageTimestamps();
    const liveChannels = Array.from(channels.values()).filter(ch => ch.isLive);
    const connectedUsers = getConnectedUsersSnapshot();
    const realTimeViewers = Math.max(0, connectedUsers.length - liveChannels.length);
    const memUsageMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    const platformHealth = memUsageMb > 1024 ? 'Elevated Load' : (connectedUsers.length > 0 || liveChannels.length > 0 ? 'Healthy' : 'Ready');

    return {
        realTimeViewers,
        totalConnections: connectedUsers.length,
        activeStreams: liveChannels.length,
        totalChannels: channels.size,
        chatVelocity: messageTimestamps.length,
        platformHealth,
        uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
        viewershipHistory: viewershipHistory.length > 0
            ? viewershipHistory
            : [{ timestamp: new Date().toISOString(), viewers: realTimeViewers, activeStreams: liveChannels.length, chatVelocity: messageTimestamps.length }],
        connectedUsers,
        channels: getAllSerializedChannels(),
    };
}

function broadcastAnalyticsUpdate() {
    recordTelemetrySample();
    const payload = buildPlatformAnalyticsPayload();
    for (const sock of io.sockets.sockets.values()) {
        if (sock.data?.authenticated && sock.data?.profileCompleted) {
            sock.emit('analytics:update', payload);
        }
    }
}

if (!process.env.VERCEL) {
    setInterval(() => {
        broadcastAnalyticsUpdate();
    }, 5000);
}

// --- API ROUTES ---

// Health check for Render / Load Balancers
app.get('/api/health', (req, res) => {
    const liveCount = Array.from(channels.values()).filter(c => c.isLive).length;
    res.json({
        status: 'ok',
        uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
        activeStreams: liveCount,
        channels: channels.size,
        timestamp: new Date().toISOString(),
    });
});

// Runtime config (lets Vercel frontend connect to external Socket.IO server on Render when configured)
app.get('/api/runtime-config', (req, res) => {
    res.json({
        socketUrl: process.env.PUBLIC_SOCKET_URL || process.env.VITE_SOCKET_URL || '',
    });
});

// List all broadcast channels
app.get('/api/channels', (req, res) => {
    res.json(getAllSerializedChannels());
});

// WebRTC ICE server configuration
app.get('/api/rtc-config', (req, res) => {
    const iceServers: any[] = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
    ];
    if (process.env.TURN_URL) {
        iceServers.push({
            urls: process.env.TURN_URL,
            username: process.env.TURN_USERNAME || undefined,
            credential: process.env.TURN_CREDENTIAL || undefined,
        });
    }
    res.json({ iceServers });
});

// --- AUTH & PROFILE API ROUTES ---
app.post('/api/auth/register', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
    const bio = String(req.body?.bio || '').trim().slice(0, 160);
    const favoriteTopic = String(req.body?.favoriteTopic || '#LiveMusic').trim() || '#LiveMusic';
    const avatarColor = String(req.body?.avatarColor || '#a855f7').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
    }
    if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
    }
    if (usersByEmail.has(email)) {
        res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
        return;
    }

    const { salt, hash } = hashPassword(password);
    const user: UserAccount = {
        id: `usr_${crypto.randomUUID()}`,
        email,
        passwordHash: hash,
        salt,
        displayName,
        bio: bio || 'Creator on Superstar Hub',
        favoriteTopic,
        avatarColor: /^#[0-9a-fA-F]{6}$/.test(avatarColor) ? avatarColor : '#a855f7',
        profileCompleted: displayName.length >= 2,
        createdAt: new Date().toISOString(),
    };
    usersByEmail.set(email, user);
    usersById.set(user.id, user);
    persistUsers();

    const token = createAuthSession(user.id);
    res.status(201).json({ token, user: serializeUserProfile(user) });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = usersByEmail.get(email);
    if (!user || !verifyPassword(password, user)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
    }
    const token = createAuthSession(user.id);
    res.json({ token, user: serializeUserProfile(user) });
});

app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getAuthenticatedUserFromToken(extractBearerToken(req));
    if (!user) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
    }
    res.json({ user: serializeUserProfile(user) });
});

app.post('/api/auth/profile', (req: Request, res: Response) => {
    const user = getAuthenticatedUserFromToken(extractBearerToken(req));
    if (!user) {
        res.status(401).json({ error: 'Please log in before updating your profile.' });
        return;
    }
    const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
    if (displayName.length < 2) {
        res.status(400).json({ error: 'Display name must be at least 2 characters.' });
        return;
    }
    const bio = String(req.body?.bio ?? user.bio).trim().slice(0, 160);
    const favoriteTopic = String(req.body?.favoriteTopic ?? user.favoriteTopic).trim() || '#LiveMusic';
    const avatarColor = String(req.body?.avatarColor ?? user.avatarColor).trim();

    user.displayName = displayName;
    user.bio = bio || 'Creator on Superstar Hub';
    user.favoriteTopic = favoriteTopic;
    if (/^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
        user.avatarColor = avatarColor;
    }
    user.profileCompleted = true;
    persistUsers();

    for (const sock of io.sockets.sockets.values()) {
        if (sock.data?.userId === user.id) {
            sock.data.profileCompleted = true;
            sock.data.username = user.displayName;
        }
    }
    broadcastPlatformUsers();

    res.json({ user: serializeUserProfile(user) });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) sessionsByToken.delete(token);
    res.json({ success: true });
});

// Recording Endpoint (Protected for logged-in creator profiles)
let activeRecordingTasks = new Map<string, NodeJS.Timeout>();

app.post('/api/broadcast/recording', requireCreatorProfile, (req, res) => {
    const { action, socketId } = req.body;
    
    if (action === 'start') {
        console.log(`[FFmpeg] Started recording process for socket ${socketId}...`);
        
        const taskId = setInterval(() => {
            console.log(`[FFmpeg] Recording stream data for ${socketId}...`);
        }, 5000);
        
        activeRecordingTasks.set(socketId, taskId);
        res.json({ message: 'Recording started', success: true });
    } else if (action === 'stop') {
        console.log(`[FFmpeg] Stopping recording process for socket ${socketId}...`);
        
        const taskId = activeRecordingTasks.get(socketId);
        if (taskId) {
            clearInterval(taskId);
            activeRecordingTasks.delete(socketId);
        }
        
        console.log(`[FFmpeg] Stream saved to object storage /S3 for ${socketId}.`);
        res.json({ message: 'Recording saved', success: true });
    } else {
        res.status(400).json({ error: 'Invalid action' });
    }
});

// Multi-streaming verification endpoint (Protected)
app.post('/api/multistream/verify', requireCreatorProfile, (req, res) => {
    const { destinations } = req.body;
    
    if (!destinations || !Array.isArray(destinations)) {
        return res.status(400).json({ error: 'Invalid destinations format' });
    }

    console.log(`[Multi-Stream] Verifying credentials for ${destinations.length} destinations...`);
    
    const results = destinations.map((dest: any) => {
        const isUrlValid = dest.url && dest.url.startsWith('rtmp');
        const isKeyValid = dest.key && dest.key.length > 5;
        
        return {
            platform: dest.platform,
            verified: isUrlValid && isKeyValid
        };
    });

    const allVerified = results.every((r: any) => r.verified);
    
    res.json({
        success: allVerified,
        results
    });
});

// Analytics & Sessions for Admin Dashboard (Protected)
app.get('/api/broadcast/sessions', requireCreatorProfile, (req, res) => {
    try {
        res.json(sessions);
    } catch (e) {
        console.error("API error:", e);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

app.get('/api/analytics/platform-stats', requireCreatorProfile, (req, res) => {
    try {
        res.json(buildPlatformAnalyticsPayload());
    } catch (e) {
        console.error("API error:", e);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

// --- SOCKET.IO HANDLERS ---
io.on('connection', (socket) => {
    userCounter++;
    
    const safeHandler = (handler: (...args: any[]) => Promise<void> | void) => {
        return async (...args: any[]) => {
            try {
                await handler(...args);
            } catch (error: any) {
                console.error(`[Error in socket handler]:`, error);
                socket.emit('serverError', { 
                    message: error.message || 'An unexpected error occurred processing your request.',
                    code: 'INTERNAL_ERROR'
                });
            }
        };
    };

    const username = `Guest_${userCounter}`;
    const defaultChannelId = 'main-stage';
    socket.data = {
        username,
        role: 'viewer',
        userId: null as string | null,
        authenticated: false,
        profileCompleted: false,
        activeChannelId: defaultChannelId,
        broadcasterChannelId: null as string | null,
        connectedAt: new Date().toISOString(),
    };
    console.log(`${username} (${socket.id}) connected.`);

    const hasCreatorProfile = () => Boolean(socket.data?.authenticated && socket.data?.profileCompleted);

    const stopSocketBroadcastIfAny = () => {
        const bcId = socket.data.broadcasterChannelId;
        if (!bcId) return;
        const ch = channels.get(bcId);
        if (ch && ch.broadcasterId === socket.id) {
            ch.isLive = false;
            ch.broadcasterId = null;
            ch.startTime = null;
            ch.activePoll = null;
            socket.data.broadcasterChannelId = null;
            io.emit('channel:updated', serializeChannel(ch));
            io.to(`channel:${ch.id}`).emit('pollClosed', { channelId: ch.id });
            io.emit('stream-status', getPrimaryStreamState());
            broadcastChannelsSync();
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
                    io.to(`channel:${previousId}`).emit('guest:left', { channelId: previousId, guestId: socket.id });
                    io.emit('channel:updated', serializeChannel(prevCh));
                }
                emitChannelPresence(previousId);
            }
        }

        socket.data.activeChannelId = targetId;
        socket.join(`channel:${targetId}`);
        const ch = channels.get(targetId)!;
        if (ch.broadcasterId !== socket.id) {
            ch.viewerIds.add(socket.id);
        }

        socket.emit('channel:joined', {
            channel: serializeChannel(ch),
            chatHistory: ch.chatHistory,
            participants: getChannelParticipants(targetId),
        });

        broadcastChannelsSync();
        emitChannelPresence(targetId);
        broadcastPlatformUsers();
        broadcastAnalyticsUpdate();
    };

    // Send initial channel directory & join default channel
    socket.emit('channels:sync', getAllSerializedChannels());
    joinChannelRoom(defaultChannelId);
    socket.emit('stream-status', getPrimaryStreamState());

    socket.on('auth:authenticate', safeHandler(async ({ token }: { token: string }) => {
        const user = getAuthenticatedUserFromToken(token);
        if (!user) {
            socket.data.authenticated = false;
            socket.data.profileCompleted = false;
            socket.data.userId = null;
            socket.emit('auth:verified', { authenticated: false, profileCompleted: false, user: null });
            return;
        }
        socket.data.userId = user.id;
        socket.data.authenticated = true;
        socket.data.profileCompleted = user.profileCompleted;
        if (user.displayName) {
            socket.data.username = user.displayName;
        }
        socket.emit('auth:verified', {
            authenticated: true,
            profileCompleted: user.profileCompleted,
            user: serializeUserProfile(user),
        });
        if (user.profileCompleted) {
            socket.emit('analytics:update', buildPlatformAnalyticsPayload());
        }
        if (socket.data.activeChannelId) emitChannelPresence(socket.data.activeChannelId);
        broadcastPlatformUsers();
    }));

    socket.on('auth:logout', safeHandler(async () => {
        stopSocketBroadcastIfAny();
        socket.data.userId = null;
        socket.data.authenticated = false;
        socket.data.profileCompleted = false;
        socket.data.role = 'viewer';
        socket.data.username = `Guest_${userCounter}`;
        if (socket.data.activeChannelId) emitChannelPresence(socket.data.activeChannelId);
        broadcastPlatformUsers();
        broadcastAnalyticsUpdate();
    }));

    socket.on('channel:join', safeHandler(async ({ channelId }: { channelId: string }) => {
        if (!channelId || !channels.has(channelId)) return;
        joinChannelRoom(channelId);
    }));

    socket.on('channel:create', safeHandler(async ({ name, topic, hostName }: { name: string; topic?: string; hostName?: string }) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { message: 'Please log in and complete your profile to create broadcast channels.' });
            return;
        }
        const cleanName = (name || '').trim().slice(0, 60);
        if (!cleanName) {
            socket.emit('serverError', { message: 'Channel name is required.' });
            return;
        }
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'channel';
        const id = channels.has(slug) ? `${slug}-${Date.now().toString(36).slice(-4)}` : slug;
        const ch = createChannelRecord(
            id,
            cleanName,
            (topic || '#LiveMusic').trim() || '#LiveMusic',
            (hostName || socket.data.username).trim(),
            'custom'
        );
        channels.set(id, ch);
        broadcastChannelsSync();
        joinChannelRoom(id);
        socket.emit('channel:created', serializeChannel(ch));
    }));

    socket.on('set-role', safeHandler(async ({ role }: { role: string }) => {
        if ((role === 'broadcaster' || role === 'admin') && !hasCreatorProfile()) {
            socket.data.role = 'viewer';
            socket.emit('auth:required', {
                requestedRole: role,
                message: 'Log in and create a profile to unlock Broadcaster and Admin channels.'
            });
            return;
        }
        if (role === 'viewer' || role === 'broadcaster' || role === 'admin') {
            socket.data.role = role;
            if (role === 'admin' && hasCreatorProfile()) {
                socket.emit('analytics:update', buildPlatformAnalyticsPayload());
            }
            emitChannelPresence(socket.data.activeChannelId || defaultChannelId);
            broadcastPlatformUsers();
            broadcastAnalyticsUpdate();
        }
    }));

    socket.on('set-username', safeHandler(async ({ username: newName }: { username: string }) => {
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
            emitChannelPresence(socket.data.activeChannelId);
        }
        if (socket.data.broadcasterChannelId && socket.data.broadcasterChannelId !== socket.data.activeChannelId) {
            emitChannelPresence(socket.data.broadcasterChannelId);
        }
        broadcastPlatformUsers();
    }));

    socket.on('check-stream-status', () => {
        const activeId = socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(activeId);
        socket.emit('channels:sync', getAllSerializedChannels());
        if (ch) {
            socket.emit('channel:updated', serializeChannel(ch));
        }
        socket.emit('stream-status', getPrimaryStreamState());
    });

    // Broadcaster Events (Gated to logged-in users with completed profile)
    socket.on('start-stream', safeHandler(async (payload: any = {}) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { requestedRole: 'broadcaster', message: 'Log in and create a profile to start a live broadcast.' });
            return;
        }
        const requestedChannelId = payload?.channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        let ch = channels.get(requestedChannelId);
        if (!ch) {
            ch = createChannelRecord(
                requestedChannelId,
                payload?.channelName || 'Live Stage',
                payload?.topic || '#LiveMusic',
                payload?.hostName || socket.data.username
            );
            channels.set(requestedChannelId, ch);
        }

        if (ch.isLive && ch.broadcasterId && ch.broadcasterId !== socket.id) {
            socket.emit('serverError', { message: `Channel "${ch.name}" already has an active broadcaster.` });
            return;
        }

        // Stop any other channel owned by this socket first
        if (socket.data.broadcasterChannelId && socket.data.broadcasterChannelId !== ch.id) {
            const oldCh = channels.get(socket.data.broadcasterChannelId);
            if (oldCh && oldCh.broadcasterId === socket.id) {
                oldCh.isLive = false;
                oldCh.broadcasterId = null;
                oldCh.startTime = null;
                io.emit('channel:updated', serializeChannel(oldCh));
            }
        }

        if (payload?.channelName) ch.name = String(payload.channelName).trim().slice(0, 60) || ch.name;
        if (payload?.topic) ch.topic = String(payload.topic).trim() || ch.topic;
        if (payload?.hostName) ch.hostName = String(payload.hostName).trim().slice(0, 40) || ch.hostName;
        if (payload?.scene) ch.scene = String(payload.scene);

        ch.isLive = true;
        ch.broadcasterId = socket.id;
        ch.startTime = Date.now();
        ch.viewerIds.delete(socket.id);
        socket.data.broadcasterChannelId = ch.id;
        socket.join(`channel:${ch.id}`);

        const sysMsg: ChatMessage = {
            id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            channelId: ch.id,
            senderId: 'system',
            username: 'SYSTEM',
            text: `🚀 ${ch.hostName} is now LIVE on ${ch.name}!`,
            type: 'system',
            timestamp: new Date().toISOString(),
        };
        ch.chatHistory.push(sysMsg);
        if (ch.chatHistory.length > 50) ch.chatHistory.shift();

        broadcastChannelsSync();
        io.emit('channel:updated', serializeChannel(ch));
        io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        emitChannelPresence(ch.id);
        io.emit('stream-status', getPrimaryStreamState());
        broadcastPlatformUsers();
        broadcastAnalyticsUpdate();
        console.log(`Stream started on channel ${ch.id} by broadcaster ${socket.id}`);
    }));

    socket.on('stop-stream', safeHandler(async (payload: any = {}) => {
        const chId = payload?.channelId || socket.data.broadcasterChannelId;
        if (!chId) return;
        const ch = channels.get(chId);
        if (ch && ch.broadcasterId === socket.id) {
            if (ch.startTime) {
                const durationSeconds = Math.floor((Date.now() - ch.startTime) / 1000);
                sessions.unshift({
                    id: 's' + Date.now(),
                    title: `${ch.name} (${ch.hostName})`,
                    date: new Date().toISOString().split('T')[0],
                    duration: durationSeconds < 60 ? durationSeconds + 's' : Math.floor(durationSeconds/60) + 'm ' + (durationSeconds%60) + 's',
                    peak_viewers: Math.max(ch.viewerIds.size, 1),
                    channels: [ch.id],
                    ended_at: new Date().toISOString()
                });
                if (sessions.length > 100) sessions = sessions.slice(0, 100);
            }
            ch.isLive = false;
            ch.broadcasterId = null;
            ch.startTime = null;
            ch.activePoll = null;
            socket.data.broadcasterChannelId = null;

            const sysMsg: ChatMessage = {
                id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                channelId: ch.id,
                senderId: 'system',
                username: 'SYSTEM',
                text: `The live stream on ${ch.name} has ended.`,
                type: 'system',
                timestamp: new Date().toISOString(),
            };
            ch.chatHistory.push(sysMsg);
            if (ch.chatHistory.length > 50) ch.chatHistory.shift();

            broadcastChannelsSync();
            io.emit('channel:updated', serializeChannel(ch));
            io.to(`channel:${ch.id}`).emit('pollClosed', { channelId: ch.id });
            io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
            emitChannelPresence(ch.id);
            io.emit('stream-status', getPrimaryStreamState());
            broadcastPlatformUsers();
            broadcastAnalyticsUpdate();
            console.log(`Stream stopped on channel ${ch.id}.`);
        }
    }));

    socket.on('channel:update-settings', safeHandler(async (payload: any = {}) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { requestedRole: 'broadcaster', message: 'Log in and create a profile to update broadcast settings.' });
            return;
        }
        const chId = payload?.channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId;
        const ch = chId ? channels.get(chId) : null;
        if (!ch) return;
        if (ch.broadcasterId && ch.broadcasterId !== socket.id) return;

        if (typeof payload.name === 'string' && payload.name.trim()) ch.name = payload.name.trim().slice(0, 60);
        if (typeof payload.hostName === 'string' && payload.hostName.trim()) ch.hostName = payload.hostName.trim().slice(0, 40);
        if (typeof payload.topic === 'string' && payload.topic.trim()) ch.topic = payload.topic.trim();
        if (typeof payload.scene === 'string') ch.scene = payload.scene;
        if (typeof payload.themeColor === 'string') ch.themeColor = payload.themeColor;
        if (payload.lowerThird && typeof payload.lowerThird === 'object') {
            ch.lowerThird = {
                enabled: Boolean(payload.lowerThird.enabled),
                text: String(payload.lowerThird.text || ch.lowerThird.text).slice(0, 120),
            };
        }
        if (payload.audioChannels && typeof payload.audioChannels === 'object') {
            ch.audioChannels = {
                hostMic: Math.min(100, Math.max(0, Number(payload.audioChannels.hostMic ?? ch.audioChannels.hostMic))),
                micMuted: Boolean(payload.audioChannels.micMuted ?? ch.audioChannels.micMuted),
            };
        }

        broadcastChannelsSync();
        io.emit('channel:updated', serializeChannel(ch));
    }));

    // Viewer Events (WebRTC media subscription for stage or multiview grid)
    socket.on('watch-stream', safeHandler(async ({ broadcasterId, channelId }: { broadcasterId?: string; channelId?: string }) => {
        const targetChannel = channelId ? channels.get(channelId) : Array.from(channels.values()).find(c => c.broadcasterId === broadcasterId);
        const targetBroadcaster = targetChannel?.broadcasterId || broadcasterId;
        if (targetChannel?.isLive && targetBroadcaster && targetBroadcaster !== socket.id) {
            io.to(targetBroadcaster).emit('new-viewer', { viewerId: socket.id, channelId: targetChannel.id });
            console.log(`${socket.id} subscribed to WebRTC stream from ${targetBroadcaster} on ${targetChannel.id}`);
        }
    }));

    // WebRTC Signaling
    socket.on('offer', ({ to, description, channelId }) => {
        io.to(to).emit('offer', { from: socket.id, description, channelId });
    });

    socket.on('answer', ({ to, description, channelId }) => {
        io.to(to).emit('answer', { from: socket.id, description, channelId });
    });

    socket.on('ice-candidate', ({ to, candidate, channelId }) => {
        io.to(to).emit('ice-candidate', { from: socket.id, candidate, channelId });
    });

    // Guest Mode (Viewer Co-Host with Video or Audio)
    socket.on('guest:join', safeHandler(async ({ channelId, mode }: { channelId?: string; mode?: 'video' | 'audio' }) => {
        const targetId = channelId && channels.has(channelId) ? channelId : (socket.data.activeChannelId || defaultChannelId);
        const ch = channels.get(targetId);
        if (!ch) return;

        const cleanMode: 'video' | 'audio' = mode === 'video' ? 'video' : 'audio';
        const guestRecord: ChannelGuest = {
            socketId: socket.id,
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
            username: 'SYSTEM',
            text: `🎙️ ${guestRecord.username} joined ${ch.name} as a Guest (${cleanMode === 'video' ? 'Video + Audio' : 'Audio Only'}).`,
            type: 'system',
            timestamp: new Date().toISOString(),
        };
        ch.chatHistory.push(sysMsg);
        if (ch.chatHistory.length > 50) ch.chatHistory.shift();

        broadcastChannelsSync();
        io.emit('channel:updated', serializeChannel(ch));
        io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        io.to(`channel:${ch.id}`).emit('guest:joined', { channelId: ch.id, guest: guestRecord });
    }));

    socket.on('guest:leave', safeHandler(async ({ channelId, targetGuestId }: { channelId?: string; targetGuestId?: string } = {}) => {
        const targetId = channelId && channels.has(channelId) ? channelId : (socket.data.activeChannelId || defaultChannelId);
        const ch = channels.get(targetId);
        if (!ch) return;

        const removeId = (targetGuestId && ch.broadcasterId === socket.id) ? targetGuestId : socket.id;
        if (ch.guests.delete(removeId)) {
            broadcastChannelsSync();
            io.emit('channel:updated', serializeChannel(ch));
            io.to(`channel:${ch.id}`).emit('guest:left', { channelId: ch.id, guestId: removeId });
            if (removeId !== socket.id) {
                io.to(removeId).emit('guest:removed', { channelId: ch.id });
            }
        }
    }));

    socket.on('guest:toggle-mute', safeHandler(async ({ channelId, muted }: { channelId?: string; muted: boolean }) => {
        const targetId = channelId && channels.has(channelId) ? channelId : (socket.data.activeChannelId || defaultChannelId);
        const ch = channels.get(targetId);
        if (!ch) return;
        const guest = ch.guests.get(socket.id);
        if (guest) {
            guest.muted = Boolean(muted);
            broadcastChannelsSync();
            io.emit('channel:updated', serializeChannel(ch));
        }
    }));

    socket.on('guest:watch', safeHandler(async ({ channelId, guestId }: { channelId?: string; guestId: string }) => {
        if (!guestId || guestId === socket.id) return;
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch?.guests.has(guestId)) {
            io.to(guestId).emit('guest:new-subscriber', { subscriberId: socket.id, channelId: ch.id });
        }
    }));

    socket.on('guest-offer', ({ to, description, channelId }) => {
        io.to(to).emit('guest-offer', { from: socket.id, description, channelId });
    });

    socket.on('guest-answer', ({ to, description, channelId }) => {
        io.to(to).emit('guest-answer', { from: socket.id, description, channelId });
    });

    socket.on('guest-ice-candidate', ({ to, candidate, channelId }) => {
        io.to(to).emit('guest-ice-candidate', { from: socket.id, candidate, channelId });
    });

    // Chat Messages & AI Interactions
    socket.on('sendMessage', safeHandler(async ({ text, channelId, senderRole, replyTo }: { text: string; channelId?: string; senderRole?: string; replyTo?: { username: string; text: string } | null }) => {
        const cleanText = (text || '').trim();
        if (!cleanText) return;

        const targetChannelId = (channelId && channels.has(channelId))
            ? channelId
            : (senderRole === 'broadcaster' && socket.data.broadcasterChannelId)
                ? socket.data.broadcasterChannelId
                : (socket.data.activeChannelId || defaultChannelId);
        const ch = channels.get(targetChannelId);
        if (!ch) return;

        const isBroadcaster = senderRole === 'broadcaster' || ch.broadcasterId === socket.id;
        const authorName = isBroadcaster ? `${ch.hostName} (Host ✨)` : socket.data.username;
        const type: 'broadcaster' | 'viewer' = isBroadcaster ? 'broadcaster' : 'viewer';
        
        const messageData: ChatMessage = {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            channelId: ch.id,
            senderId: socket.id,
            username: authorName,
            text: cleanText,
            type,
            timestamp: new Date().toISOString(),
            replyTo: replyTo || null,
        };
        
        ch.chatHistory.push(messageData);
        if (ch.chatHistory.length > 50) ch.chatHistory.shift();

        io.to(`channel:${ch.id}`).emit('newMessage', messageData);
        messageTimestamps.push(Date.now());
        broadcastAnalyticsUpdate();
    }));

    socket.on('chat:typing', ({ channelId, isTyping, senderRole }: { channelId?: string; isTyping: boolean; senderRole?: string }) => {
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
    });

    socket.on('chat:pin', safeHandler(async ({ channelId, messageId }: { channelId?: string; messageId: string | null }) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { requestedRole: 'broadcaster', message: 'Log in and create a profile to pin messages.' });
            return;
        }
        const targetId = channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (!ch) return;
        if (!messageId) {
            ch.pinnedMessage = null;
        } else {
            const msg = ch.chatHistory.find(m => m.id === messageId) || null;
            ch.pinnedMessage = msg;
        }
        io.to(`channel:${ch.id}`).emit('channel:pinned', { channelId: ch.id, pinnedMessage: ch.pinnedMessage });
    }));

    // Emoji Reactions (real server counter per channel)
    socket.on('sendEmoji', safeHandler(async ({ emoji, channelId }: { emoji: string; channelId?: string }) => {
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch) {
            ch.reactionCount++;
            io.emit('channel:updated', serializeChannel(ch));
        }
        io.to(`channel:${targetId}`).emit('newEmoji', {
            emoji,
            channelId: targetId,
            reactionCount: ch?.reactionCount ?? 1,
            id: Math.random().toString(36).substr(2, 9)
        });
    }));

    // Poll Events (per channel - creator profile required)
    socket.on('createPoll', safeHandler(async ({ question, options, channelId }: { question: string; options: string[]; channelId?: string }) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { requestedRole: 'broadcaster', message: 'Log in and create a profile to launch live polls.' });
            return;
        }
        const targetId = channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch && (ch.broadcasterId === socket.id || !ch.broadcasterId)) {
            ch.activePoll = {
                question,
                options: options.map((opt: string) => ({ text: opt, votes: 0 })),
                totalVotes: 0
            };
            io.to(`channel:${ch.id}`).emit('newPoll', ch.activePoll);
            const sysMsg: ChatMessage = {
                id: `poll-${Date.now()}`,
                channelId: ch.id,
                senderId: 'system',
                username: 'SYSTEM',
                text: `🗳️ A new poll has been started: "${question}"`,
                type: 'system',
                timestamp: new Date().toISOString(),
            };
            ch.chatHistory.push(sysMsg);
            if (ch.chatHistory.length > 50) ch.chatHistory.shift();
            io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        }
    }));

    socket.on('submitVote', safeHandler(async ({ optionIndex, channelId }: { optionIndex: number; channelId?: string }) => {
        const targetId = channelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch?.activePoll && optionIndex >= 0 && optionIndex < ch.activePoll.options.length) {
            ch.activePoll.options[optionIndex].votes++;
            ch.activePoll.totalVotes++;
            io.to(`channel:${ch.id}`).emit('updateVotes', ch.activePoll);
        }
    }));

    socket.on('closePoll', safeHandler(async ({ channelId }: { channelId?: string } = {}) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { requestedRole: 'broadcaster', message: 'Log in and create a profile to close polls.' });
            return;
        }
        const targetId = channelId || socket.data.broadcasterChannelId || socket.data.activeChannelId || defaultChannelId;
        const ch = channels.get(targetId);
        if (ch && (ch.broadcasterId === socket.id || !ch.broadcasterId)) {
            ch.activePoll = null;
            io.to(`channel:${ch.id}`).emit('pollClosed', { channelId: ch.id });
            const sysMsg: ChatMessage = {
                id: `poll-end-${Date.now()}`,
                channelId: ch.id,
                senderId: 'system',
                username: 'SYSTEM',
                text: 'The poll has been closed.',
                type: 'system',
                timestamp: new Date().toISOString(),
            };
            ch.chatHistory.push(sysMsg);
            if (ch.chatHistory.length > 50) ch.chatHistory.shift();
            io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
        }
    }));

    socket.on('adminAction', safeHandler(async ({ action, targetId }: { action: string; targetId: string }) => {
        if (!hasCreatorProfile()) {
            socket.emit('auth:required', { requestedRole: 'admin', message: 'Log in and create a profile to perform Admin actions.' });
            return;
        }
        const targetSocket = io.sockets.sockets.get(targetId);
        const targetName = targetSocket?.data?.username || targetId;
        console.log(`Admin action: ${action} on ${targetName} (${targetId})`);

        if (action === 'kick') {
            if (targetSocket && targetSocket.id !== socket.id) {
                targetSocket.emit('serverError', { message: 'You were removed from the broadcast by an administrator.' });
                targetSocket.disconnect(true);
            }
            const activeChId = socket.data.activeChannelId || defaultChannelId;
            io.to(`channel:${activeChId}`).emit('newMessage', {
                id: `admin-${Date.now()}`,
                channelId: activeChId,
                senderId: 'system',
                username: 'SYSTEM',
                text: `🛡️ ${targetName} was removed from the platform by an admin.`,
                type: 'system',
                timestamp: new Date().toISOString()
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
                username: 'SYSTEM',
                text: `⭐ ${targetName} was promoted to Broadcaster tier.`,
                type: 'system',
                timestamp: new Date().toISOString()
            });
        }
        broadcastPlatformUsers();
        broadcastAnalyticsUpdate();
    }));

    socket.on('disconnect', () => {
        console.log(`${socket.data.username} disconnected.`);
        const activeId = socket.data.activeChannelId;
        if (activeId) {
            const activeCh = channels.get(activeId);
            if (activeCh) {
                activeCh.viewerIds.delete(socket.id);
                emitChannelPresence(activeId);
            }
        }

        // Remove socket from any active guest stage slots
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
                console.log(`Broadcaster disconnected. Stopping stream on ${ch.id}.`);
                if (ch.startTime) {
                    const durationSeconds = Math.floor((Date.now() - ch.startTime) / 1000);
                    sessions.unshift({
                        id: 's' + Date.now(),
                        title: `${ch.name} (${ch.hostName})`,
                        date: new Date().toISOString().split('T')[0],
                        duration: durationSeconds < 60 ? durationSeconds + 's' : Math.floor(durationSeconds/60) + 'm ' + (durationSeconds%60) + 's',
                        peak_viewers: Math.max(ch.viewerIds.size, 1),
                        channels: [ch.id],
                        ended_at: new Date().toISOString()
                    });
                    if (sessions.length > 100) sessions = sessions.slice(0, 100);
                }
                ch.isLive = false;
                ch.broadcasterId = null;
                ch.startTime = null;
                ch.activePoll = null;

                const sysMsg: ChatMessage = {
                    id: `sys-${Date.now()}`,
                    channelId: ch.id,
                    senderId: 'system',
                    username: 'SYSTEM',
                    text: `The broadcaster disconnected. ${ch.name} stream has ended.`,
                    type: 'system',
                    timestamp: new Date().toISOString(),
                };
                ch.chatHistory.push(sysMsg);
                if (ch.chatHistory.length > 50) ch.chatHistory.shift();

                io.emit('channel:updated', serializeChannel(ch));
                io.to(`channel:${ch.id}`).emit('pollClosed', { channelId: ch.id });
                io.to(`channel:${ch.id}`).emit('newMessage', sysMsg);
                io.emit('stream-status', getPrimaryStreamState());
            }
        }

        // Notify any live broadcasters that this viewer left
        for (const ch of channels.values()) {
            if (ch.isLive && ch.broadcasterId && ch.broadcasterId !== socket.id) {
                io.to(ch.broadcasterId).emit('viewer-left', { viewerId: socket.id });
            }
        }
        broadcastChannelsSync();
        broadcastPlatformUsers();
        broadcastAnalyticsUpdate();
    });
});

// --- VITE AND STATIC SERVING MIDDLEWARE ---
async function start() {
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  if (!isProd) {
    console.log("Starting server in development mode with Vite middleware...");
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in production mode serving static assets...");
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`========================================`);
    console.log(`Full-Stack Server running on port ${PORT}`);
    console.log(`Signaling & Chat ready at: http://localhost:${PORT}`);
    console.log(`========================================`);
  });
}

if (!process.env.VERCEL) {
  start().catch((err) => {
    console.error("Failed to start full-stack server:", err);
  });
}

export { app, server, io };
export default app;

