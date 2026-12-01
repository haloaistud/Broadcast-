const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldElse = `            } else {
                noStreamMessage.classList.remove('hidden');
                streamView.classList.add('hidden');
                liveIndicatorNav.classList.add('hidden');
                if (remoteVideo) remoteVideo.srcObject = null;
                if (currentRole === 'viewer') stopStreamTimer();
            }`;

const newElse = `            } else {
                noStreamMessage.classList.remove('hidden');
                streamView.classList.add('hidden');
                liveIndicatorNav.classList.add('hidden');
                if (remoteVideo) remoteVideo.srcObject = null;
                if (currentRole === 'viewer') stopStreamTimer();
                
                // Clean up any existing peer connections on stream stop
                Object.values(peerConnections).forEach(pc => pc.close());
                peerConnections = {};
            }`;

html = html.replace(oldElse, newElse);
fs.writeFileSync('index.html', html);
