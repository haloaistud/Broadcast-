const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const newBodyStart = `<body>
    <div class="flex h-screen w-full overflow-hidden">
        <!-- App Sidebar -->
        <aside class="w-72 flex-shrink-0 bg-black/40 backdrop-blur-xl border-r border-white/10 hidden lg:flex flex-col h-full z-40">
            <div class="p-6 border-b border-white/10 flex items-center gap-3">
                <img src="/src/assets/images/superstar_app_icon_1784839923418.jpg" alt="Logo" class="w-10 h-10 rounded-xl shadow-lg border border-white/20 object-cover">
                <span class="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#ff6b6b] to-[#4ecdc4]">Superstar Hub</span>
            </div>
            
            <div class="p-4 space-y-8 overflow-y-auto">
                <!-- Topics -->
                <div>
                    <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 px-2">Trending Topics</h3>
                    <div class="flex flex-wrap gap-2 px-2">
                        <span class="px-3 py-1.5 bg-purple-500/10 text-purple-300 rounded-full text-xs cursor-pointer hover:bg-purple-500/30 border border-purple-500/20 transition-all">#LiveMusic</span>
                        <span class="px-3 py-1.5 bg-blue-500/10 text-blue-300 rounded-full text-xs cursor-pointer hover:bg-blue-500/30 border border-blue-500/20 transition-all">#TechTalks</span>
                        <span class="px-3 py-1.5 bg-pink-500/10 text-pink-300 rounded-full text-xs cursor-pointer hover:bg-pink-500/30 border border-pink-500/20 transition-all">#Gaming</span>
                        <span class="px-3 py-1.5 bg-green-500/10 text-green-300 rounded-full text-xs cursor-pointer hover:bg-green-500/30 border border-green-500/20 transition-all">#Podcasts</span>
                    </div>
                </div>

                <!-- Friends List -->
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
                </div>

                <!-- Listening List -->
                <div>
                    <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 px-2">Listeners (Current Room)</h3>
                    <div class="space-y-1" id="listeningListContainer">
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all">
                            <div class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm font-bold text-white shadow-inner">U1</div>
                            <div class="text-sm font-medium text-gray-200">User123</div>
                        </div>
                        <div class="flex items-center gap-3 p-2 hover:bg-white/5 rounded-xl cursor-pointer transition-all">
                            <div class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm font-bold text-white shadow-inner">XM</div>
                            <div class="text-sm font-medium text-gray-200">XGamer</div>
                        </div>
                    </div>
                </div>
            </div>
        </aside>

        <!-- Main Content Area -->
        <main class="flex-1 flex flex-col h-full overflow-y-auto relative bg-transparent">
            <nav class="navbar sticky top-0 z-50">
                <div class="nav-logo lg:hidden">Superstar Hub</div>
                <div class="hidden lg:block text-sm text-gray-400 font-medium">Welcome to the Stage</div>
                <div class="nav-actions flex items-center gap-4">
                    <div id="live-indicator-nav" class="hidden">● LIVE</div>
                    <button class="btn btn-primary btn-small" onclick="openAuthModal('login')">Log In</button>
                    <button class="btn btn-success btn-small" onclick="openAuthModal('signup')">Sign Up</button>
                </div>
            </nav>
            <div class="container flex-1 pb-20">`;

html = html.replace(/<body>\s*<nav class="navbar">[\s\S]*?<div class="container">/, newBodyStart);
html = html.replace(/<\/body>/, "            </div>\n        </main>\n    </div>\n</body>");

fs.writeFileSync('index.html', html);
