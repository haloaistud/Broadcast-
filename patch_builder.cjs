const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldPollCreator = `<div class="tool-panel" id="poll-creator">`;
const newBuilder = `                        <!-- AI Builder Tools -->
                        <div class="tool-panel">
                            <h3 style="font-size:1.5em; margin-bottom:20px; display: flex; align-items: center; gap: 8px;">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-pink-400"><path d="M12 2v4"></path><path d="M12 18v4"></path><path d="M4.93 4.93l2.83 2.83"></path><path d="M16.24 16.24l2.83 2.83"></path><path d="M2 12h4"></path><path d="M18 12h4"></path><path d="M4.93 19.07l2.83-2.83"></path><path d="M16.24 7.76l2.83-2.83"></path></svg>
                                AI Builder Studio
                            </h3>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                <div class="bg-black/30 p-4 rounded-xl border border-gray-600">
                                    <h4 class="font-bold text-sm text-gray-300 mb-2">Generate Script</h4>
                                    <textarea id="aiScriptPrompt" class="w-full p-2 rounded-lg bg-gray-800 border border-gray-600 text-sm focus:border-pink-500 focus:outline-none mb-2" rows="2" placeholder="Topic for AI script..."></textarea>
                                    <button class="btn btn-primary w-full text-sm py-1.5" onclick="generateScript()">✨ Write Script</button>
                                    <div id="aiScriptResult" class="mt-3 text-xs text-gray-400 bg-black/50 p-2 rounded hidden whitespace-pre-wrap"></div>
                                </div>
                                <div class="bg-black/30 p-4 rounded-xl border border-gray-600">
                                    <h4 class="font-bold text-sm text-gray-300 mb-2">Media Generation (Stubs)</h4>
                                    <div class="space-y-2">
                                        <button class="btn w-full text-sm py-1.5 bg-gray-700 hover:bg-gray-600 text-white border border-gray-600" onclick="showNotification('Voice Generation Job Queued. Needs TTS provider.', 'info')">🎙️ Generate Voice</button>
                                        <button class="btn w-full text-sm py-1.5 bg-gray-700 hover:bg-gray-600 text-white border border-gray-600" onclick="showNotification('Avatar Render Job Queued. Needs rendering engine.', 'info')">👤 Generate Avatar</button>
                                        <button class="btn w-full text-sm py-1.5 bg-gray-700 hover:bg-gray-600 text-white border border-gray-600" onclick="showNotification('Clip Generation Job Queued. Needs video processor.', 'info')">🎬 Extract Highlight Clip</button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div class="tool-panel" id="poll-creator">`;

html = html.replace(oldPollCreator, newBuilder);
fs.writeFileSync('index.html', html);
