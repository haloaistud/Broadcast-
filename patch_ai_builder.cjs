const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const target = `<h3 style="font-size:1.5em; margin-bottom:20px;">User Tools</h3>`;

const newHTML = `                    <div class="tool-panel">
                        <h3 style="font-size:1.5em; margin-bottom:20px; display: flex; align-items: center; gap: 8px;">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-[#fbbf24]"><path d="M12 2v20"></path><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
                            AI Builder Studio
                        </h3>
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                            <!-- Script Generation -->
                            <div class="bg-black/30 p-4 rounded-xl border border-gray-600 flex flex-col">
                                <h4 class="font-bold text-sm text-[#fbbf24] mb-2 flex items-center gap-2">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                                    Generate Script
                                </h4>
                                <textarea id="aiScriptPrompt" class="w-full bg-black/40 border border-gray-600 rounded-lg p-2 text-sm text-gray-200 mb-2 h-20 resize-none focus:border-[#fbbf24] focus:outline-none" placeholder="E.g., A stream about the latest tech news"></textarea>
                                <button class="btn w-full text-sm py-2 bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] text-black font-bold rounded-lg" onclick="generateScript(event)">✨ Write Script (with Google Search)</button>
                                <div id="aiScriptResult" class="mt-3 p-3 bg-white/5 rounded-lg text-xs text-gray-300 hidden overflow-y-auto max-h-32 whitespace-pre-wrap"></div>
                            </div>

                            <!-- Image Generation -->
                            <div class="bg-black/30 p-4 rounded-xl border border-gray-600 flex flex-col">
                                <h4 class="font-bold text-sm text-[#ec4899] mb-2 flex items-center gap-2">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                                    Generate High-Quality Image
                                </h4>
                                <input type="text" id="aiImagePrompt" class="w-full bg-black/40 border border-gray-600 rounded-lg p-2 text-sm text-gray-200 mb-2 focus:border-[#ec4899] focus:outline-none" placeholder="E.g., A futuristic DJ setup">
                                <select id="aiImageSize" class="w-full bg-black/40 border border-gray-600 rounded-lg p-2 text-sm text-gray-200 mb-2 focus:border-[#ec4899] focus:outline-none">
                                    <option value="1K">1K Resolution</option>
                                    <option value="2K">2K Resolution</option>
                                    <option value="4K">4K Resolution</option>
                                </select>
                                <button class="btn w-full text-sm py-2 bg-gradient-to-r from-[#ec4899] to-[#be185d] text-white font-bold rounded-lg" onclick="generateImage(event)">🎨 Create Image</button>
                                <div id="aiImageResult" class="mt-3 hidden rounded-lg overflow-hidden border border-gray-600">
                                    <img id="aiImageDisplay" src="" alt="Generated" class="w-full h-auto">
                                </div>
                            </div>

                            <!-- Video Generation -->
                            <div class="bg-black/30 p-4 rounded-xl border border-gray-600 flex flex-col">
                                <h4 class="font-bold text-sm text-[#a855f7] mb-2 flex items-center gap-2">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                                    Animate Image into Video
                                </h4>
                                <input type="file" id="aiVideoImage" accept="image/*" class="w-full text-xs text-gray-400 mb-2 file:mr-2 file:py-1 file:px-2 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#a855f7]/20 file:text-[#a855f7] hover:file:bg-[#a855f7]/30">
                                <input type="text" id="aiVideoPrompt" class="w-full bg-black/40 border border-gray-600 rounded-lg p-2 text-sm text-gray-200 mb-2 focus:border-[#a855f7] focus:outline-none" placeholder="Animation prompt (optional)">
                                <select id="aiVideoAspect" class="w-full bg-black/40 border border-gray-600 rounded-lg p-2 text-sm text-gray-200 mb-2 focus:border-[#a855f7] focus:outline-none">
                                    <option value="16:9">16:9 Landscape</option>
                                    <option value="9:16">9:16 Portrait</option>
                                </select>
                                <button class="btn w-full text-sm py-2 bg-gradient-to-r from-[#a855f7] to-[#7e22ce] text-white font-bold rounded-lg" onclick="generateVideo(event)">🎬 Animate Video</button>
                                <div id="aiVideoStatus" class="mt-2 text-xs text-center text-gray-400 hidden">Generating... this may take a few minutes.</div>
                                <div id="aiVideoResult" class="mt-3 hidden rounded-lg overflow-hidden border border-gray-600 relative aspect-video">
                                    <video id="aiVideoDisplay" src="" controls class="w-full h-full object-cover"></video>
                                </div>
                            </div>
                        </div>
                    </div>

                    <h3 style="font-size:1.5em; margin-bottom:20px;">User Tools</h3>`;

html = html.replace(target, newHTML);
fs.writeFileSync('index.html', html);
