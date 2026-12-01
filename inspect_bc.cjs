const fs = require('fs');
const cheerio = require('cheerio');
let html = fs.readFileSync('index.html', 'utf8');
const $ = cheerio.load(html);

const $bcGrid = $('#broadcasterContent .broadcast-grid');
console.log("broadcaster grid children:", $bcGrid.children().length);
$bcGrid.children().each((i, el) => {
    console.log("child " + i + " classes:", $(el).attr('class'));
});

