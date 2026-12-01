const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldTimer = `        function startStreamTimer() {
            if (streamDurationInterval) clearInterval(streamDurationInterval);
            streamStartTime = Date.now();
            streamDurationInterval = setInterval(() => {`;

const newTimer = `        function startStreamTimer(serverStartTime) {
            if (streamDurationInterval) clearInterval(streamDurationInterval);
            streamStartTime = serverStartTime || Date.now();
            streamDurationInterval = setInterval(() => {`;

const oldStatusTimer = `                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                    startStreamTimer();
                }`;

const newStatusTimer = `                if (currentRole === 'viewer') {
                    socket.emit('watch-stream', { broadcasterId: state.broadcasterId });
                    startStreamTimer(state.startTime);
                }`;

const oldSim = `            liveIndicatorNav.classList.remove('hidden');
            document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
            startStreamTimer();`;

const newSim = `            liveIndicatorNav.classList.remove('hidden');
            document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
            startStreamTimer();`; // Actually wait, startStream on broadcaster also calls startStreamTimer without args. 

const oldStart = `            document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
            startStreamTimer();
        } catch (err) {`;

// Let the startStream event from server trigger the real startStreamTimer instead, OR we just set it locally and sync if needed. But in startStream we emit 'start-stream', then server responds with 'stream-status' to everyone, including broadcaster!
// Let's modify stream-status so BOTH broadcaster and viewer get the timer.

html = html.replace(oldTimer, newTimer);
html = html.replace(oldStatusTimer, newStatusTimer);
fs.writeFileSync('index.html', html);
