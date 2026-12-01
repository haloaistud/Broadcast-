const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldBtns = `                            <button id="recordBtn" class="big-btn" style="background: var(--btn-warning-gradient);" onclick="toggleRecording()">⏺️ Start Recording</button>
                        </div>`;
const newBtns = `                            <button id="recordBtn" class="big-btn" style="background: var(--btn-warning-gradient);" onclick="toggleRecording()">⏺️ Start Recording</button>
                            <button id="shareScreenBtn" class="big-btn" style="background: var(--primary-gradient);" onclick="shareScreen()">💻 Share Screen</button>
                        </div>`;

html = html.replace(oldBtns, newBtns);

const newJS = `
        async function shareScreen() {
            try {
                if (!localStream) {
                    showNotification("Start the stream first before sharing screen", "warning");
                    return;
                }
                const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
                const screenTrack = screenStream.getVideoTracks()[0];
                
                screenTrack.onended = () => {
                    navigator.mediaDevices.getUserMedia({ video: true }).then(camStream => {
                        const camTrack = camStream.getVideoTracks()[0];
                        replaceVideoTrack(camTrack);
                    }).catch(err => {
                        console.error("Could not revert to camera:", err);
                    });
                };
                
                replaceVideoTrack(screenTrack);
                showNotification("Screen sharing started", "success");
            } catch (err) {
                console.error("Error sharing screen:", err);
                showNotification("Could not share screen", "error");
            }
        }

        function replaceVideoTrack(newTrack) {
            if (localStream) {
                const oldTrack = localStream.getVideoTracks()[0];
                if (oldTrack) {
                    localStream.removeTrack(oldTrack);
                    oldTrack.stop();
                }
                localStream.addTrack(newTrack);
            }
            
            if (localVideo) {
                localVideo.srcObject = localStream;
            }
            
            Object.values(peerConnections).forEach(pc => {
                const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
                if (sender) {
                    sender.replaceTrack(newTrack).catch(e => console.error("Error replacing track:", e));
                }
            });
        }
`;

html = html.replace('        function stopStream() {', newJS + '\\n        function stopStream() {');

fs.writeFileSync('index.html', html);
