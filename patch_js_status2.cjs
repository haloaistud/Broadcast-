const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldStatus = `        socket.on('stream-status', (state) => {
            if (state.isLive) {
                noStreamMessage.classList.add('hidden');
                streamView.classList.remove('hidden');
                liveIndicatorNav.classList.remove('hidden');
                
                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                    startStreamTimer(state.startTime);
                }
            } else {`;

const newStatus = `        socket.on('stream-status', (state) => {
            if (state.isLive) {
                noStreamMessage.classList.add('hidden');
                streamView.classList.remove('hidden');
                liveIndicatorNav.classList.remove('hidden');
                
                startStreamTimer(state.startTime);
                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                } else if (currentRole === 'broadcaster') {
                    document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
                }
            } else {`;

html = html.replace(oldStatus, newStatus);
fs.writeFileSync('index.html', html);
