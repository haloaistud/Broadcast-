const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldStart = `                socket.emit('start-stream');
                showNotification("Stream started successfully!", "success");
                liveIndicatorNav.classList.remove('hidden');
                document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
                startStreamTimer();
            } catch (err) {`;

const newStart = `                socket.emit('start-stream');
                showNotification("Stream started successfully!", "success");
                // The rest (timer, UI indicators) are handled by socket.on('stream-status')
            } catch (err) {`;

const oldStartSim = `        function startSimulatedStream() {
            // Simplified for mockup
            socket.emit('start-stream');
            showNotification("Simulated stream started!", "success");
            liveIndicatorNav.classList.remove('hidden');
            document.getElementById('broadcasterStatsOverlay').style.display = 'flex';
            startStreamTimer();
        }`;

const newStartSim = `        function startSimulatedStream() {
            // Simplified for mockup
            socket.emit('start-stream');
            showNotification("Simulated stream started!", "success");
            // The rest is handled by stream-status
        }`;

html = html.replace(oldStart, newStart);
html = html.replace(oldStartSim, newStartSim);
fs.writeFileSync('index.html', html);
