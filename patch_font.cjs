const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldFont = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;700;900&display=swap" rel="stylesheet">`;
const newFont = `<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <style>
        body { font-family: 'Fredoka', sans-serif !important; }
        * { font-family: 'Fredoka', sans-serif; }
    </style>`;

html = html.replace(oldFont, newFont);
fs.writeFileSync('index.html', html);
