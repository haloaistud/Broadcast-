const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const oldSessions = `app.get('/api/broadcast/sessions', (req, res) => {
    res.json(sessions);
});`;

const newSessions = `app.get('/api/broadcast/sessions', (req, res) => {
    try {
        res.json(sessions);
    } catch (e) {
        console.error("API error:", e);
        res.status(500).json({ error: "Internal Server Error" });
    }
});`;

const oldStats = `app.get('/api/analytics/platform-stats', (req, res) => {
    cleanMessageTimestamps();
    const activeViewersCount = Math.max(0, io.sockets.sockets.size - (streamState.broadcasterId ? 1 : 0));
    res.json({
        realTimeViewers: activeViewersCount,
        activeStreams: streamState.isLive ? 1 : 0,
        chatVelocity: messageTimestamps.length,
        platformHealth: "Excellent",
        viewershipData: [15, 22, 18, 30, 42, 35, 48, 55, 62, 58, 45, activeViewersCount].map(v => Math.max(10, v * 1.5))
    });
});`;

const newStats = `app.get('/api/analytics/platform-stats', (req, res) => {
    try {
        cleanMessageTimestamps();
        const activeViewersCount = Math.max(0, io.sockets.sockets.size - (streamState.broadcasterId ? 1 : 0));
        res.json({
            realTimeViewers: activeViewersCount,
            activeStreams: streamState.isLive ? 1 : 0,
            chatVelocity: messageTimestamps.length,
            platformHealth: "Excellent",
            viewershipData: [15, 22, 18, 30, 42, 35, 48, 55, 62, 58, 45, activeViewersCount].map(v => Math.max(10, v * 1.5))
        });
    } catch (e) {
        console.error("API error:", e);
        res.status(500).json({ error: "Internal Server Error" });
    }
});`;

ts = ts.replace(oldSessions, newSessions);
ts = ts.replace(oldStats, newStats);

fs.writeFileSync('server.ts', ts);
