const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldRoleSelector = `            <div class="role-selector">
                <button class="role-btn viewer active btn" data-role="viewer">Join as Viewer</button>
                <button class="role-btn broadcaster btn" data-role="broadcaster">Go Live as Broadcaster</button>
                <button class="role-btn admin btn" data-role="admin">Admin Panel</button>
            </div>`;

const newRoleSelector = `            <div class="flex justify-center mt-6">
                <div class="relative bg-[#1a1a3e]/80 backdrop-blur-md p-1.5 rounded-2xl flex items-center gap-2 border border-white/10 shadow-xl overflow-hidden role-selector-container">
                    <!-- Sliding background for active state -->
                    <div id="role-slider" class="absolute top-1.5 left-1.5 h-[calc(100%-12px)] w-[120px] bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl transition-all duration-300 ease-out z-0"></div>
                    
                    <button class="role-btn viewer active relative z-10 px-6 py-2.5 rounded-xl font-medium text-sm text-white transition-colors duration-300" data-role="viewer">Viewer</button>
                    <button class="role-btn broadcaster relative z-10 px-6 py-2.5 rounded-xl font-medium text-sm text-gray-400 hover:text-white transition-colors duration-300" data-role="broadcaster">Broadcaster</button>
                    <button class="role-btn admin relative z-10 px-6 py-2.5 rounded-xl font-medium text-sm text-gray-400 hover:text-white transition-colors duration-300" data-role="admin">Admin</button>
                </div>
            </div>`;

html = html.replace(oldRoleSelector, newRoleSelector);
fs.writeFileSync('index.html', html);
