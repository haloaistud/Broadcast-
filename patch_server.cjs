const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const oldState = `let streamState = {
    isLive: false,
    broadcasterId: null as string | null,
};`;

const newState = `let streamState = {
    isLive: false,
    broadcasterId: null as string | null,
    startTime: null as number | null,
};`;

const oldStart = `        streamState.isLive = true;
        streamState.broadcasterId = socket.id;
        io.emit('stream-status', streamState);`;

const newStart = `        streamState.isLive = true;
        streamState.broadcasterId = socket.id;
        streamState.startTime = Date.now();
        io.emit('stream-status', streamState);`;

const oldStop = `        if (socket.id === streamState.broadcasterId) {
            streamState.isLive = false;
            streamState.broadcasterId = null;
            activePoll = null;
            io.emit('stream-status', streamState);`;

const newStop = `        if (socket.id === streamState.broadcasterId) {
            streamState.isLive = false;
            streamState.broadcasterId = null;
            streamState.startTime = null;
            activePoll = null;
            io.emit('stream-status', streamState);`;

const oldDisconnect = `        if (socket.id === streamState.broadcasterId) {
            console.log('Broadcaster disconnected. Stopping stream.');
            streamState.isLive = false;
            streamState.broadcasterId = null;
            activePoll = null;
            io.emit('stream-status', streamState);`;

const newDisconnect = `        if (socket.id === streamState.broadcasterId) {
            console.log('Broadcaster disconnected. Stopping stream.');
            streamState.isLive = false;
            streamState.broadcasterId = null;
            streamState.startTime = null;
            activePoll = null;
            io.emit('stream-status', streamState);`;

ts = ts.replace(oldState, newState);
ts = ts.replace(oldStart, newStart);
ts = ts.replace(oldStop, newStop);
ts = ts.replace(oldDisconnect, newDisconnect);

fs.writeFileSync('server.ts', ts);
