const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldCSS = `.main-content { display: none; }        .main-content.active { display: block; animation: fadeIn 0.5s ease-in-out; }`;
const newCSS = `.main-content { display: none; opacity: 0; transform: translateY(10px); transition: opacity 0.3s ease, transform 0.3s ease; }        .main-content.active { display: block; opacity: 1; transform: translateY(0); }`;

html = html.replace(oldCSS, newCSS);
fs.writeFileSync('index.html', html);
