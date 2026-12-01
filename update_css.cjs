const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const cheerio = require('cheerio');
const $ = cheerio.load(html);

// Remove the old stray empty div
$('.flex.flex-col.gap-y-\\[30px\\]:empty').remove();

// Update styles for the layout
$('style').append(`
    .broadcast-main-col {
        display: flex;
        flex-direction: column;
        gap: 24px;
        min-width: 0;
    }
    .broadcast-side-col {
        display: flex;
        flex-direction: column;
        gap: 24px;
        min-width: 0;
    }
    .chat-container {
        flex: 1;
        min-height: 400px;
        height: auto;
        background: rgba(10, 10, 15, 0.7);
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        backdrop-filter: blur(10px);
        box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        margin-top: 24px;
    }
`);

fs.writeFileSync('index.html', $.html());
