const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldVideoPlayer = `                        <div class="video-player relative">
                            <video id="remoteVideo" autoplay playsinline style="width:100%; height:100%;"></video>
                            <div id="viewer-cue-card-container"></div>
                            <!-- Floating Emojis Action Bar -->`;

const newVideoPlayer = `                        <div class="video-player relative">
                            <video id="remoteVideo" autoplay playsinline style="width:100%; height:100%;"></video>
                            <div id="viewer-cue-card-container"></div>
                            
                            <!-- Real-time Stats Overlay -->
                            <div class="absolute top-4 left-4 z-40 flex items-center gap-3 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 shadow-lg font-mono text-xs">
                                <div class="flex items-center gap-1.5 text-gray-200">
                                    <div class="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
                                    <span id="viewerStreamDuration">00:00:00</span>
                                </div>
                                <div class="w-px h-3 bg-white/20"></div>
                                <div class="flex items-center gap-1.5 text-blue-300">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                                    <span id="viewerViewerCount">1,204</span>
                                </div>
                                <div class="w-px h-3 bg-white/20"></div>
                                <div class="flex items-center gap-1.5 text-pink-400">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                                    <span id="viewerReactionCount">0</span>
                                </div>
                            </div>
                            
                            <!-- Floating Emojis Action Bar -->`;

html = html.replace(oldVideoPlayer, newVideoPlayer);
fs.writeFileSync('index.html', html);
