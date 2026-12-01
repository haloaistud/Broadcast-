const fs = require('fs');
const cheerio = require('cheerio');

let html = fs.readFileSync('index.html', 'utf8');
const $ = cheerio.load(html);

// Viewer Layout Refactor
const $viewerGrid = $('#stream-view > .broadcast-grid');
const $viewerLeftCol = $viewerGrid.children('.flex.flex-col.gap-y-6').first();
const $viewerChat = $viewerGrid.children('.chat-container').first();

if ($viewerLeftCol.length && $viewerChat.length) {
    // We want chat to be under the Video Channel (and audio channels). 
    // Let's just append it to the left col, before the Share panel.
    const $sharePanel = $viewerLeftCol.children('.tool-panel');
    $viewerChat.insertBefore($sharePanel);
    
    // Move share panel to a new right col
    const $viewerRightCol = $('<div class="flex flex-col gap-y-6"></div>');
    $sharePanel.appendTo($viewerRightCol);
    
    $viewerRightCol.appendTo($viewerGrid);
}

// Broadcaster Layout Refactor
const $broadcasterGrid = $('#broadcasterContent > .broadcast-grid');
const $bcLeftCol = $broadcasterGrid.children('.broadcast-main-col').first();
const $bcRightCol = $broadcasterGrid.children('.flex.flex-col').last();

if ($bcLeftCol.length && $bcRightCol.length) {
    const $bcChat = $bcRightCol.children('.chat-container').first();
    const $bcStreamingPanel = $bcLeftCol.children('.streaming-panel').first();
    
    // Put chat under the streaming panel in the left col
    $bcChat.insertAfter($bcStreamingPanel);
    
    // Move all tool panels (except Stream Tools which is related to video/audio) to the right col
    // Let's find all tool-panels in left col
    const $toolPanels = $bcLeftCol.children('.tool-panel');
    $toolPanels.each((i, el) => {
        const $el = $(el);
        const title = $el.find('h3').text();
        if (title.includes('Stream Tools')) {
            // Keep in left col, maybe insert after streaming panel
        } else {
            // Move to right col
            $el.appendTo($bcRightCol);
        }
    });
}

// Modify CSS for chat to make it look better under video
$('style').append(`
    .chat-container {
        min-height: 400px;
        height: auto;
        border-radius: 15px;
    }
`);

fs.writeFileSync('index.html', $.html());
console.log("Layout updated");
