const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldAdminDashboard = `                    <!-- Admin Dashboard Page -->
                    <div id="admin-page-dashboard" class="admin-page active">
                        <h2 class="text-2xl font-bold mb-6">Platform Dashboard</h2>
                        <div class="stats-grid">
                            <div class="stat-card">`;

const newAdminDashboard = `                    <!-- Admin Dashboard Page -->
                    <div id="admin-page-dashboard" class="admin-page active">
                        <h2 class="text-2xl font-bold mb-6 text-white">Platform Dashboard</h2>
                        <div class="stats-grid">
                            <div class="stat-card">`;

const oldSessions = `                                <!-- Chart bars will be injected by JS -->
                                <p class="text-gray-500">Loading chart data...</p>
                            </div>
                        </div>
                    </div>`;

const newSessions = `                                <!-- Chart bars will be injected by JS -->
                                <p class="text-gray-500">Loading chart data...</p>
                            </div>
                        </div>
                        
                        <!-- Recent Sessions Panel -->
                        <h3 class="text-xl font-bold mb-4 mt-8 text-gray-200">Recent Broadcast Sessions</h3>
                        <div class="admin-card overflow-hidden">
                            <div class="table-container">
                                <table class="styled-table" id="sessionsTable">
                                    <thead><tr><th>Session ID</th><th>Title</th><th>Date</th><th>Duration</th><th>Peak Viewers</th></tr></thead>
                                    <tbody id="sessionsTbody">
                                        <tr><td colspan="5" class="text-center text-gray-500 py-4">Loading sessions...</td></tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>`;

const oldUsers = `                                    <tr><td>StreamKing99</td><td>king@email.com</td><td>Broadcaster</td><td><button class="btn btn-small btn-danger">Suspend</button></td></tr>
                                    <tr><td>Viewer_123</td><td>viewer@email.com</td><td>Viewer</td><td><button class="btn btn-small btn-primary">Promote</button></td></tr>
                                    <tr><td>AdminUser</td><td>admin@email.com</td><td>Admin</td><td><button class="btn btn-small" disabled>N/A</button></td></tr>`;

const newUsers = `                                    <tr id="user-1"><td>StreamKing99</td><td>king@email.com</td><td>Broadcaster</td><td class="flex gap-2"><button class="btn btn-small btn-primary" onclick="promoteUser('user-1')">Promote</button><button class="btn btn-small btn-danger" onclick="kickUser('user-1')">Kick</button></td></tr>
                                    <tr id="user-2"><td>Viewer_123</td><td>viewer@email.com</td><td>Viewer</td><td class="flex gap-2"><button class="btn btn-small btn-primary" onclick="promoteUser('user-2')">Promote</button><button class="btn btn-small btn-danger" onclick="kickUser('user-2')">Kick</button></td></tr>
                                    <tr id="user-3"><td>AdminUser</td><td>admin@email.com</td><td>Admin</td><td><button class="btn btn-small" disabled>N/A</button></td></tr>`;

html = html.replace(oldAdminDashboard, newAdminDashboard);
html = html.replace(oldSessions, newSessions);
html = html.replace(oldUsers, newUsers);

fs.writeFileSync('index.html', html);
