const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldStartStream = `        async function startStream() {
            try {
                localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                if (localVideo) {
                    localVideo.srcObject = localStream;
                }
                socket.emit('start-stream');
                showNotification("Stream started successfully!", "success");
                liveIndicatorNav.classList.remove('hidden');
            } catch (err) {`;

const newStartStream = `        async function startStream() {
            try {
                localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                if (localVideo) {
                    localVideo.srcObject = localStream;
                }
                socket.emit('start-stream');
                showNotification("Stream started successfully!", "success");
                liveIndicatorNav.classList.remove('hidden');
                document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
                startStreamTimer();
            } catch (err) {`;

const oldStartSimulated = `        function startSimulatedStream() {
            // Simplified for mockup
            socket.emit('start-stream');
            showNotification("Simulated stream started!", "success");
            liveIndicatorNav.classList.remove('hidden');
        }`;

const newStartSimulated = `        function startSimulatedStream() {
            // Simplified for mockup
            socket.emit('start-stream');
            showNotification("Simulated stream started!", "success");
            liveIndicatorNav.classList.remove('hidden');
            document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
            startStreamTimer();
        }`;

const oldStopStream = `        function stopStream() {
            if (localStream) {
                localStream.getTracks().forEach(track => track.stop());
                localStream = null;
            }
            if (localVideo) {
                localVideo.srcObject = null;
            }
            socket.emit('stop-stream');
            showNotification("Stream ended.", "info");
            liveIndicatorNav.classList.add('hidden');
        }`;

const newStopStream = `        function stopStream() {
            if (localStream) {
                localStream.getTracks().forEach(track => track.stop());
                localStream = null;
            }
            if (localVideo) {
                localVideo.srcObject = null;
            }
            socket.emit('stop-stream');
            showNotification("Stream ended.", "info");
            liveIndicatorNav.classList.add('hidden');
            document.getElementById('broadcasterStatsOverlay').style.display = 'none';
            stopStreamTimer();
        }`;

html = html.replace(oldStartStream, newStartStream);
html = html.replace(oldStartSimulated, newStartSimulated);
html = html.replace(oldStopStream, newStopStream);

fs.writeFileSync('index.html', html);
