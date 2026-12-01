const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldFriends = `                <!-- Friends List -->
                <div>
                    <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex justify-between items-center px-2">
                        Friends
                        <span class="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-[10px]">4</span>
                    </h3>
                    <div class="space-y-1">
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all">
                            <div class="relative">
                                <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-yellow-400 to-orange-500 flex items-center justify-center text-sm font-bold text-white shadow">A</div>
                                <div class="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-[#1a1a3e] rounded-full"></div>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-white truncate">Alice Walker</div>
                                <div class="text-[11px] text-gray-400 truncate">Playing #TechTalks</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all">
                            <div class="relative">
                                <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-400 to-purple-500 flex items-center justify-center text-sm font-bold text-white shadow">B</div>
                                <div class="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-[#1a1a3e] rounded-full"></div>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-white truncate">Bob Smith</div>
                                <div class="text-[11px] text-gray-400 truncate">Online</div>
                            </div>
                        </div>
                    </div>
                </div>`;

const newBroadcasters = `                <!-- Broadcasters -->
                <div>
                    <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 px-2 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-400"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x2="12" y1="19" y2="22"></line></svg>
                        Broadcasters
                    </h3>
                    <div class="space-y-1">
                        <!-- Current Broadcaster -->
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all border border-indigo-500/30 bg-indigo-500/10">
                            <div class="relative">
                                <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-500 to-indigo-500 flex items-center justify-center text-sm font-bold text-white shadow">
                                    <span class="absolute -top-1 -right-1 text-[10px]">🎙️</span>
                                </div>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-indigo-300 truncate">Streamer 101</div>
                                <div class="text-[11px] text-indigo-400/80 truncate">Current Host</div>
                            </div>
                        </div>
                        <!-- Past Broadcasters -->
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all opacity-70">
                            <div class="relative">
                                <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-gray-500 to-gray-700 flex items-center justify-center text-sm font-bold text-white shadow">A</div>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-gray-300 truncate">Alice Walker</div>
                                <div class="text-[11px] text-gray-500 truncate">Past Host</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all opacity-70">
                            <div class="relative">
                                <div class="w-8 h-8 rounded-full bg-gradient-to-tr from-gray-500 to-gray-700 flex items-center justify-center text-sm font-bold text-white shadow">P</div>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-gray-300 truncate">PastPro</div>
                                <div class="text-[11px] text-gray-500 truncate">Past Host</div>
                            </div>
                        </div>
                    </div>
                </div>`;

html = html.replace(oldFriends, newBroadcasters);
fs.writeFileSync('index.html', html);
