const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldAdminJS = `        async function fetchAdminStats() {
            try {
                // In a real app, this would be a secure, authenticated endpoint
                const response = await fetch('/api/analytics/platform-stats');
                if(!response.ok) throw new Error('Failed to fetch stats');
                const data = await response.json();`;

const newAdminJS = `        async function fetchAdminStats() {
            try {
                // In a real app, this would be a secure, authenticated endpoint
                const response = await fetch('/api/analytics/platform-stats');
                if(!response.ok) throw new Error('Failed to fetch stats');
                const data = await response.json();
                
                // Fetch sessions
                const sessionsRes = await fetch('/api/broadcast/sessions');
                if(sessionsRes.ok) {
                    const sessions = await sessionsRes.json();
                    renderSessions(sessions);
                }
                `;

const oldRenderChart = `                    chartContainer.appendChild(bar);
                });
            } catch (err) {
                console.error("Error fetching admin stats:", err);
            }
        }`;

const newRenderChart = `                    chartContainer.appendChild(bar);
                });
            } catch (err) {
                console.error("Error fetching admin stats:", err);
            }
        }
        
        function renderSessions(sessions) {
            const tbody = document.getElementById('sessionsTbody');
            if(!tbody) return;
            if(sessions.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center text-gray-500 py-4">No recent sessions found.</td></tr>';
                return;
            }
            tbody.innerHTML = sessions.map(s => \`
                <tr>
                    <td class="font-mono text-xs text-indigo-300">\${s.id}</td>
                    <td>\${s.title}</td>
                    <td>\${s.date}</td>
                    <td>\${s.duration}</td>
                    <td><span class="bg-indigo-500/20 text-indigo-400 px-2 py-1 rounded-md text-xs">\${s.peak_viewers} peak</span></td>
                </tr>
            \`).join('');
        }
        
        function promoteUser(id) {
            showNotification('User promoted successfully.', 'success');
            const row = document.getElementById(id);
            if(row) row.cells[2].innerText = 'Broadcaster';
            socket.emit('adminAction', { action: 'promote', targetId: id });
        }
        
        function kickUser(id) {
            showNotification('User kicked from platform.', 'warning');
            const row = document.getElementById(id);
            if(row) row.remove();
            socket.emit('adminAction', { action: 'kick', targetId: id });
        }`;

html = html.replace(oldAdminJS, newAdminJS);
html = html.replace(oldRenderChart, newRenderChart);

fs.writeFileSync('index.html', html);
