const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldStatus = `        socket.on('stream-status', (state) => {
            if (state.isLive) {
                noStreamMessage.classList.add('hidden');
                streamView.classList.remove('hidden');
                liveIndicatorNav.classList.remove('hidden');
                
                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                }
            } else {
                noStreamMessage.classList.remove('hidden');
                streamView.classList.add('hidden');
                liveIndicatorNav.classList.add('hidden');
                if (remoteVideo) remoteVideo.srcObject = null;
            }
        });`;

const newStatus = `        socket.on('stream-status', (state) => {
            if (state.isLive) {
                noStreamMessage.classList.add('hidden');
                streamView.classList.remove('hidden');
                liveIndicatorNav.classList.remove('hidden');
                
                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                    startStreamTimer();
                }
            } else {
                noStreamMessage.classList.remove('hidden');
                streamView.classList.add('hidden');
                liveIndicatorNav.classList.add('hidden');
                if (remoteVideo) remoteVideo.srcObject = null;
                if (currentRole === 'viewer') stopStreamTimer();
            }
        });`;

html = html.replace(oldStatus, newStatus);
fs.writeFileSync('index.html', html);
