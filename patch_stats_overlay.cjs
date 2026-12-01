const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

html = html.replace(/bg-red-500/g, 'bg-[#ec4899]');
html = html.replace(/text-blue-300/g, 'text-[#fbbf24]');
html = html.replace(/text-pink-400/g, 'text-[#a855f7]');
html = html.replace(/text-pink-300/g, 'text-[#c084fc]');
html = html.replace(/text-indigo-400/g, 'text-[#fbbf24]'); // Just for matching gold color on video channels
html = html.replace(/text-yellow-400/g, 'text-[#fbbf24]');
html = html.replace(/bg-indigo-500/g, 'bg-[#fbbf24]');
html = html.replace(/bg-pink-500/g, 'bg-[#a855f7]');

fs.writeFileSync('index.html', html);
