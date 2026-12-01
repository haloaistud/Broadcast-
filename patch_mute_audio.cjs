const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');
const cheerio = require('cheerio');
const $ = cheerio.load(html);

// Find the streaming controls
const $controls = $('.streaming-controls').first();
if ($controls.length) {
    $controls.append(`
        <button id="muteAudioBtn" class="big-btn" style="background: #4f46e5;" onclick="toggleMuteAudio()">🎤 Mute Audio</button>
    `);
}

// Add the JS function
const jsToAdd = `
        let isAudioMuted = false;
        function toggleMuteAudio() {
            if (!localStream) {
                showNotification("Start the stream first", "warning");
                return;
            }
            const audioTrack = localStream.getAudioTracks()[0];
            if (audioTrack) {
                isAudioMuted = !isAudioMuted;
                audioTrack.enabled = !isAudioMuted;
                const btn = document.getElementById('muteAudioBtn');
                if (isAudioMuted) {
                    btn.innerHTML = '🔇 Unmute Audio';
                    btn.style.background = 'var(--btn-danger-gradient)';
                    showNotification("Audio muted", "info");
                } else {
                    btn.innerHTML = '🎤 Mute Audio';
                    btn.style.background = '#4f46e5';
                    showNotification("Audio unmuted", "info");
                }
            } else {
                showNotification("No audio track found", "warning");
            }
        }
`;

// Insert the JS function inside the script tag
// We'll just replace 'function stopStream() {' with the new function + 'function stopStream() {'
html = $.html();
html = html.replace('function stopStream() {', jsToAdd + '\\n        function stopStream() {');

fs.writeFileSync('index.html', html);
console.log("Mute audio button added");
