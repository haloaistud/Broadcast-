const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldAnswer = `        socket.on('answer', async ({ from, description }) => {
            const pc = peerConnections[from];
            if (pc) {
                await pc.setRemoteDescription(new RTCSessionDescription(description));
            }
        });`;

const newAnswer = `        socket.on('answer', async ({ from, description }) => {
            const pc = peerConnections[from];
            if (pc) {
                try {
                    if (pc.signalingState !== 'stable') {
                        await pc.setRemoteDescription(new RTCSessionDescription(description));
                    }
                } catch (err) {
                    console.error("Error setting remote description:", err);
                }
            }
        });`;

html = html.replace(oldAnswer, newAnswer);
fs.writeFileSync('index.html', html);
