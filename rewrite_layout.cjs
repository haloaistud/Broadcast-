const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

// We will do some DOM manipulation using regex or simply by replacing large blocks.
// Actually, it might be safer to use cheerio to manipulate the DOM easily.
