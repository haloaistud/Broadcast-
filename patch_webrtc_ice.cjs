const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldIce = `        socket.on('ice-candidate', async ({ from, candidate }) => {
            const pc = peerConnections[from];
            if (pc) {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
            }
        });`;

const newIce = `        socket.on('ice-candidate', async ({ from, candidate }) => {
            const pc = peerConnections[from];
            if (pc) {
                try {
                    await pc.addIceCandidate(new RTCIceCandidate(candidate));
                } catch (err) {
                    console.error("Error adding ICE candidate:", err);
                }
            }
        });`;

html = html.replace(oldIce, newIce);
fs.writeFileSync('index.html', html);
