const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldSlider = `bg-gradient-to-r from-purple-600 to-indigo-600`;
const newSlider = `bg-gradient-to-r from-[#a855f7] to-[#ec4899]`;
html = html.replace(oldSlider, newSlider);

fs.writeFileSync('index.html', html);
