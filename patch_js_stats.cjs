const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldJs = `        // --- EMOJI REACTION SYSTEM ---
        function sendEmoji(emoji) {
            socket.emit('sendEmoji', { emoji });
        }

        socket.on('newEmoji', ({ emoji, id }) => {`;

const newJs = `        // --- REAL-TIME STATS LOGIC ---
        let streamStartTime = null;
        let streamDurationInterval = null;
        let currentViewers = 1204;
        let currentReactions = 0;
        
        function updateStatsUI() {
            document.getElementById('viewerViewerCount').innerText = currentViewers.toLocaleString();
            document.getElementById('broadcasterViewerCount').innerText = currentViewers.toLocaleString();
            document.getElementById('viewerReactionCount').innerText = currentReactions.toLocaleString();
            document.getElementById('broadcasterReactionCount').innerText = currentReactions.toLocaleString();
        }
        
        function formatDuration(ms) {
            const totalSeconds = Math.floor(ms / 1000);
            const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
            const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
            const seconds = String(totalSeconds % 60).padStart(2, '0');
            return \`\${hours}:\${minutes}:\${seconds}\`;
        }
        
        function startStreamTimer() {
            if (streamDurationInterval) clearInterval(streamDurationInterval);
            streamStartTime = Date.now();
            streamDurationInterval = setInterval(() => {
                const duration = formatDuration(Date.now() - streamStartTime);
                document.getElementById('viewerStreamDuration').innerText = duration;
                document.getElementById('broadcasterStreamDuration').innerText = duration;
            }, 1000);
            
            // Randomly fluctuate viewer count for effect
            setInterval(() => {
                const change = Math.floor(Math.random() * 11) - 3; // -3 to +7
                currentViewers = Math.max(1, currentViewers + change);
                updateStatsUI();
            }, 5000);
        }
        
        function stopStreamTimer() {
            if (streamDurationInterval) {
                clearInterval(streamDurationInterval);
                streamDurationInterval = null;
            }
        }

        // --- EMOJI REACTION SYSTEM ---
        function sendEmoji(emoji) {
            socket.emit('sendEmoji', { emoji });
            currentReactions++;
            updateStatsUI();
        }

        socket.on('newEmoji', ({ emoji, id }) => {
            currentReactions++;
            updateStatsUI();`;

html = html.replace(oldJs, newJs);
fs.writeFileSync('index.html', html);
