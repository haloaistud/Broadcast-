const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldVideo = `                        <div class="video-player relative mt-6">
                           <video id="localVideo" autoplay playsinline muted style="width:100%; height:100%;"></video>
                           
                           <!-- Real-time Stats Overlay -->`;

const newVideo = `                        <!-- Main Video Channel -->
                        <div class="bg-black/20 p-2 rounded-2xl border border-white/10 shadow-lg mt-6">
                            <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 ml-2 flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-400"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                                Video Channel: Main Cam
                            </h3>
                            <div class="video-player relative rounded-xl overflow-hidden" style="border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; margin-bottom: 0;">
                                <video id="localVideo" autoplay playsinline muted style="width:100%; height:100%;"></video>
                                
                                <!-- Real-time Stats Overlay -->`;

const oldToolPanel = `                           </div>
                        </div>

                        <div class="tool-panel" id="poll-creator">`;

const newToolPanel = `                            </div>
                            </div>
                        </div>

                        <!-- Audio Channels Grid -->
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <!-- Audio Channel 1 -->
                            <div class="bg-black/40 backdrop-blur-md p-4 rounded-xl border border-white/10 shadow-md">
                                <div class="flex justify-between items-center mb-3">
                                    <h3 class="text-xs font-semibold text-indigo-400 uppercase tracking-wider flex items-center gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x2="12" y1="19" y2="22"></line></svg>
                                        Audio CH 1: Host Mic
                                    </h3>
                                    <div class="flex gap-1 h-4 items-center">
                                        <div class="w-1 h-3 bg-indigo-500 rounded-full animate-[bounce_1s_infinite_100ms]"></div>
                                        <div class="w-1 h-4 bg-indigo-500 rounded-full animate-[bounce_1s_infinite_200ms]"></div>
                                        <div class="w-1 h-2 bg-indigo-500 rounded-full animate-[bounce_1s_infinite_300ms]"></div>
                                        <div class="w-1 h-3 bg-indigo-500 rounded-full animate-[bounce_1s_infinite_400ms]"></div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-3">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-gray-400"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
                                    <input type="range" class="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-indigo-500" value="80">
                                </div>
                            </div>
                            <!-- Audio Channel 2 -->
                            <div class="bg-black/40 backdrop-blur-md p-4 rounded-xl border border-white/10 shadow-md">
                                <div class="flex justify-between items-center mb-3">
                                    <h3 class="text-xs font-semibold text-pink-400 uppercase tracking-wider flex items-center gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
                                        Audio CH 2: Music / Game
                                    </h3>
                                    <div class="flex gap-1 h-4 items-center">
                                        <div class="w-1 h-2 bg-pink-500 rounded-full animate-[bounce_1.2s_infinite_100ms]"></div>
                                        <div class="w-1 h-4 bg-pink-500 rounded-full animate-[bounce_1.2s_infinite_200ms]"></div>
                                        <div class="w-1 h-3 bg-pink-500 rounded-full animate-[bounce_1.2s_infinite_300ms]"></div>
                                        <div class="w-1 h-4 bg-pink-500 rounded-full animate-[bounce_1.2s_infinite_400ms]"></div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-3">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-gray-400"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                                    <input type="range" class="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-pink-500" value="60">
                                </div>
                            </div>
                        </div>

                        <!-- Broadcaster Tools: Sound & FX -->
                        <div class="tool-panel">
                            <h3 style="font-size:1.5em; margin-bottom:20px; display: flex; align-items: center; gap: 8px;">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-400"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                Broadcaster Tools: Sound & FX
                            </h3>
                            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                <button class="bg-black/30 hover:bg-indigo-500/20 border border-gray-600 hover:border-indigo-500 p-3 rounded-xl transition-all flex flex-col items-center justify-center gap-2" onclick="showNotification('Airhorn played!', 'info')">
                                    <span class="text-2xl">🎺</span>
                                    <span class="text-xs font-medium">Airhorn</span>
                                </button>
                                <button class="bg-black/30 hover:bg-pink-500/20 border border-gray-600 hover:border-pink-500 p-3 rounded-xl transition-all flex flex-col items-center justify-center gap-2" onclick="showNotification('Applause played!', 'info')">
                                    <span class="text-2xl">👏</span>
                                    <span class="text-xs font-medium">Applause</span>
                                </button>
                                <button class="bg-black/30 hover:bg-green-500/20 border border-gray-600 hover:border-green-500 p-3 rounded-xl transition-all flex flex-col items-center justify-center gap-2" onclick="showNotification('Voice FX: Robot enabled', 'success')">
                                    <span class="text-2xl">🤖</span>
                                    <span class="text-xs font-medium">Robot FX</span>
                                </button>
                                <button class="bg-black/30 hover:bg-purple-500/20 border border-gray-600 hover:border-purple-500 p-3 rounded-xl transition-all flex flex-col items-center justify-center gap-2" onclick="showNotification('Voice FX: Reverb enabled', 'success')">
                                    <span class="text-2xl">🎤</span>
                                    <span class="text-xs font-medium">Studio Reverb</span>
                                </button>
                            </div>
                        </div>

                        <div class="tool-panel" id="poll-creator">`;

html = html.replace(oldVideo, newVideo);
html = html.replace(oldToolPanel, newToolPanel);
fs.writeFileSync('index.html', html);
