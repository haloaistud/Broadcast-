const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const oldState = `let streamState = {
    isLive: false,
    broadcasterId: null as string | null,
    startTime: null as number | null,
};`;

const newState = `let streamState = {
    isLive: false,
    broadcasterId: null as string | null,
    startTime: null as number | null,
};
let sessions: any[] = [];
`;

const oldDisconnect = `        if (socket.id === streamState.broadcasterId) {
            console.log('Broadcaster disconnected. Stopping stream.');
            streamState.isLive = false;
            streamState.broadcasterId = null;
            streamState.startTime = null;`;

const newDisconnect = `        if (socket.id === streamState.broadcasterId) {
            console.log('Broadcaster disconnected. Stopping stream.');
            if (streamState.startTime) {
                const durationSeconds = Math.floor((Date.now() - streamState.startTime) / 1000);
                sessions.unshift({
                    id: 's' + Date.now(),
                    title: 'Live Broadcast Session',
                    date: new Date().toISOString().split('T')[0],
                    duration: durationSeconds < 60 ? durationSeconds + 's' : Math.floor(durationSeconds/60) + 'm ' + (durationSeconds%60) + 's',
                    peak_viewers: Math.max(0, io.engine.clientsCount - 1),
                    channels: ['main'],
                    ended_at: new Date().toISOString()
                });
                if (sessions.length > 100) sessions = sessions.slice(0, 100);
            }
            streamState.isLive = false;
            streamState.broadcasterId = null;
            streamState.startTime = null;`;

const oldStop = `        if (socket.id === streamState.broadcasterId) {
            streamState.isLive = false;
            streamState.broadcasterId = null;
            streamState.startTime = null;`;

const newStop = `        if (socket.id === streamState.broadcasterId) {
            if (streamState.startTime) {
                const durationSeconds = Math.floor((Date.now() - streamState.startTime) / 1000);
                sessions.unshift({
                    id: 's' + Date.now(),
                    title: 'Live Broadcast Session',
                    date: new Date().toISOString().split('T')[0],
                    duration: durationSeconds < 60 ? durationSeconds + 's' : Math.floor(durationSeconds/60) + 'm ' + (durationSeconds%60) + 's',
                    peak_viewers: Math.max(0, io.engine.clientsCount - 1),
                    channels: ['main'],
                    ended_at: new Date().toISOString()
                });
                if (sessions.length > 100) sessions = sessions.slice(0, 100);
            }
            streamState.isLive = false;
            streamState.broadcasterId = null;
            streamState.startTime = null;`;

const oldEndpoint = `// Analytics Platform Stats for Admin Dashboard
app.get('/api/analytics/platform-stats', (req, res) => {`;

const newEndpoint = `// Analytics Platform Stats for Admin Dashboard
app.get('/api/broadcast/sessions', (req, res) => {
    res.json(sessions);
});
app.get('/api/analytics/platform-stats', (req, res) => {`;

ts = ts.replace(oldState, newState);
ts = ts.replace(oldDisconnect, newDisconnect);
ts = ts.replace(oldStop, newStop);
ts = ts.replace(oldEndpoint, newEndpoint);

fs.writeFileSync('server.ts', ts);
