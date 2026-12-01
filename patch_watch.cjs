const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldStatus = `                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                }`;

const newStatus = `                if (currentRole === 'viewer') {
                    if (!peerConnections[state.broadcasterId]) {
                        socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                    }
                }`;

html = html.replace(oldStatus, newStatus);
fs.writeFileSync('index.html', html);
