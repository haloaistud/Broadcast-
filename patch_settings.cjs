const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldSettingsStart = `                    <div class="tool-panel">
                        <h3 style="font-size:1.5em; margin-bottom:20px;">User Tools</h3>`;

const newSettings = `                    <div class="tool-panel">
                        <h3 style="font-size:1.5em; margin-bottom:20px;">Channel Settings & Profile</h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                            <div class="bg-black/20 p-4 rounded-xl border border-gray-600">
                                <h4 class="font-bold text-gray-300 border-b border-gray-600 pb-2 mb-3">Profile Information</h4>
                                <div class="space-y-3">
                                    <div>
                                        <label class="block text-xs font-medium text-gray-400 mb-1">Display Name</label>
                                        <input type="text" id="broadcasterNameInput" class="w-full p-2 rounded-lg bg-gray-800 border border-gray-600 text-sm focus:border-indigo-500 focus:outline-none" value="Streamer 101">
                                    </div>
                                    <div>
                                        <label class="block text-xs font-medium text-gray-400 mb-1">Channel Bio</label>
                                        <textarea class="w-full p-2 rounded-lg bg-gray-800 border border-gray-600 text-sm focus:border-indigo-500 focus:outline-none" rows="2">Welcome to my channel!</textarea>
                                    </div>
                                </div>
                            </div>
                            <div class="bg-black/20 p-4 rounded-xl border border-gray-600">
                                <h4 class="font-bold text-gray-300 border-b border-gray-600 pb-2 mb-3">Theme & Chat Appearance</h4>
                                <div class="space-y-3">
                                    <div>
                                        <label class="block text-xs font-medium text-gray-400 mb-2">Primary Theme Color</label>
                                        <div class="flex gap-2" id="themeColorSelector">
                                            <button class="w-8 h-8 rounded-full bg-[#ff6b6b] border-2 border-white theme-btn" data-color="#ff6b6b" onclick="setThemeColor('#ff6b6b')"></button>
                                            <button class="w-8 h-8 rounded-full bg-[#4ecdc4] border-2 border-transparent theme-btn" data-color="#4ecdc4" onclick="setThemeColor('#4ecdc4')"></button>
                                            <button class="w-8 h-8 rounded-full bg-[#e056fd] border-2 border-transparent theme-btn" data-color="#e056fd" onclick="setThemeColor('#e056fd')"></button>
                                            <button class="w-8 h-8 rounded-full bg-[#f9ca24] border-2 border-transparent theme-btn" data-color="#f9ca24" onclick="setThemeColor('#f9ca24')"></button>
                                        </div>
                                    </div>
                                    <button class="btn btn-primary w-full mt-2" onclick="saveSettings()">Save Changes</button>
                                </div>
                            </div>
                        </div>

                        <h3 style="font-size:1.5em; margin-bottom:20px;">User Tools</h3>`;

html = html.replace(oldSettingsStart, newSettings);
fs.writeFileSync('index.html', html);
