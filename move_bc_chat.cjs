const fs = require('fs');
const cheerio = require('cheerio');

let html = fs.readFileSync('index.html', 'utf8');
const $ = cheerio.load(html);

// Broadcaster Layout Refactor
const $broadcasterGrid = $('#broadcasterContent > .broadcast-grid');
const $bcLeftCol = $broadcasterGrid.children('.broadcast-main-col').first();
const $bcRightCol = $broadcasterGrid.children('.flex.flex-col.gap-y-\\[30px\\]').first(); // The escaped brackets might have failed before, let's use a simpler selector

// fallback if the exact class string doesn't match
const $rightColList = $broadcasterGrid.children('.flex');
let $actualRightCol = null;
$rightColList.each((i, el) => {
    if ($(el).hasClass('flex-col')) {
        $actualRightCol = $(el);
    }
});

if ($bcLeftCol.length && $actualRightCol) {
    const $bcChat = $actualRightCol.children('.chat-container').first();
    const $bcStreamingPanel = $bcLeftCol.children('.streaming-panel').first();
    
    if ($bcChat.length && $bcStreamingPanel.length) {
        $bcChat.insertAfter($bcStreamingPanel);
        console.log("Moved broadcaster chat to left col");
    }
    
    // Move all tool panels (except Stream Tools) to the right col
    const $toolPanels = $bcLeftCol.children('.tool-panel');
    $toolPanels.each((i, el) => {
        const $el = $(el);
        const title = $el.find('h3').text();
        if (title.includes('Stream Tools')) {
            // keep it
            console.log("Kept Stream Tools in left col");
        } else {
            $el.appendTo($actualRightCol);
            console.log("Moved " + title + " to right col");
        }
    });
}

fs.writeFileSync('index.html', $.html());
