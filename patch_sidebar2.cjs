const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldListening = `                <!-- Listening List -->
                <div>
                    <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 px-2">Listening List</h3>`;

const newListening = `                <!-- Viewers List -->
                <div>
                    <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 px-2 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-pink-400"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                        Current Viewers
                    </h3>`;

html = html.replace(oldListening, newListening);
fs.writeFileSync('index.html', html);
