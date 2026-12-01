const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldNoStream = `            <div id="no-stream-message" class="text-center py-16">
                <h2 class="text-2xl font-bold text-gray-400">The stage is quiet for now.</h2>
                <p class="text-gray-500 mt-2">There is no active live stream at the moment. Please check back later!</p>
            </div>`;

const newNoStream = `            <div id="no-stream-message" class="text-center py-16 flex flex-col items-center justify-center">
                <div class="relative w-64 h-64 md:w-80 md:h-80 mb-8 rounded-full overflow-hidden border-4 border-[#a855f7] shadow-[0_0_50px_rgba(168,85,247,0.4)]">
                    <img src="/src/assets/images/superstar_app_icon_1784839923418.jpg" alt="Hero Image" class="w-full h-full object-cover">
                    <div class="absolute inset-0 bg-gradient-to-t from-[#090514] via-transparent to-transparent"></div>
                </div>
                <h2 class="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#fbbf24] via-[#ec4899] to-[#a855f7] mb-4">Superstar Broadcast Hub</h2>
                <p class="text-lg text-gray-400 max-w-lg mx-auto">The stage is currently being prepared. Check back shortly for the next live performance!</p>
            </div>`;

html = html.replace(oldNoStream, newNoStream);

const oldSidebarBrand = `                <span class="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#ff6b6b] to-[#4ecdc4]">Superstar Hub</span>`;
const newSidebarBrand = `                <span class="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#fbbf24] to-[#a855f7]">Superstar Hub</span>`;

html = html.replace(oldSidebarBrand, newSidebarBrand);

const oldWelcome = `<h2 style="text-align: center; font-size: 1.8em; margin-bottom: 25px; color: var(--indie-color); font-weight:600;">Welcome to the Live Stream!</h2>`;
const newWelcome = `<h2 style="text-align: center; font-size: 2.2em; margin-bottom: 25px; background: linear-gradient(135deg, var(--warning-color), var(--success-color)); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight:700;">Superstar Live Stage</h2>`;
html = html.replace(oldWelcome, newWelcome);

fs.writeFileSync('index.html', html);
