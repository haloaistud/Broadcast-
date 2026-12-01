const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const jsInjection = `
        // --- CHANNEL SETTINGS LOGIC ---
        let currentThemeColor = '#ff6b6b';
        function setThemeColor(color) {
            currentThemeColor = color;
            document.querySelectorAll('.theme-btn').forEach(btn => {
                if(btn.dataset.color === color) {
                    btn.classList.add('border-white');
                    btn.classList.remove('border-transparent');
                } else {
                    btn.classList.remove('border-white');
                    btn.classList.add('border-transparent');
                }
            });
            document.documentElement.style.setProperty('--live-color', color);
            document.documentElement.style.setProperty('--primary-gradient', \`linear-gradient(135deg, \${color}, #4ecdc4)\`);
        }
        
        function saveSettings() {
            const name = document.getElementById('broadcasterNameInput').value;
            showNotification(\`Settings saved! Name: \${name}\`, 'success');
            // Notify viewers via socket if we were building a full backend
            socket.emit('update-channel-settings', { name, themeColor: currentThemeColor });
        }
        
        function displayPollCueCard(poll) {`;

html = html.replace('        function displayPollCueCard(poll) {', jsInjection);
fs.writeFileSync('index.html', html);
