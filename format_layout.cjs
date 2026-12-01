const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

// Use Cheerio to cleanly rebuild the layout
const cheerio = require('cheerio');
const $ = cheerio.load(html);

// 1. Viewer Layout
const $viewerGrid = $('#stream-view > .broadcast-grid');
if ($viewerGrid.length) {
    // Empty the grid and rebuild it
    const $viewerLeft = $('<div class="broadcast-main-col flex flex-col gap-y-6"></div>');
    const $viewerRight = $('<div class="broadcast-side-col flex flex-col gap-y-6"></div>');
    
    // Find pieces
    const $videoBox = $viewerGrid.find('.bg-black\\/20.p-2.rounded-2xl').first();
    const $audioGrid = $viewerGrid.find('.grid.grid-cols-1.md\\:grid-cols-2').first();
    const $chat = $viewerGrid.find('.chat-container').first();
    const $sharePanel = $viewerGrid.find('.tool-panel').first(); // Share this stream
    
    $viewerLeft.append($videoBox);
    $viewerLeft.append($chat);
    
    $viewerRight.append($audioGrid);
    $viewerRight.append($sharePanel);
    
    $viewerGrid.empty();
    $viewerGrid.append($viewerLeft);
    $viewerGrid.append($viewerRight);
}

// 2. Broadcaster Layout
const $broadcasterGrid = $('#broadcasterContent > .broadcast-grid');
if ($broadcasterGrid.length) {
    const $bcLeft = $('<div class="broadcast-main-col flex flex-col gap-y-6"></div>');
    const $bcRight = $('<div class="broadcast-side-col flex flex-col gap-y-6"></div>');
    
    // Find pieces
    const $streamControls = $broadcasterGrid.find('.streaming-panel').first(); // this contains controls + video + stream tools
    // Wait, streaming-panel contains video. Let's keep them together or separate?
    // Actually, .streaming-panel has Stream Controls & Preview, buttons, Video, AND Stream Tools!
    // No, stream tools is a separate .tool-panel
    
    const $allToolPanels = $broadcasterGrid.find('.tool-panel');
    const $chat = $broadcasterGrid.find('.chat-container').first();
    const $root = $broadcasterGrid.find('#root');
    
    $bcLeft.append($streamControls);
    $bcLeft.append($chat);
    
    $allToolPanels.each((i, el) => {
        $bcRight.append($(el));
    });
    
    if ($root.length) {
        $bcRight.append($root);
    }
    
    $broadcasterGrid.empty();
    $broadcasterGrid.append($bcLeft);
    $broadcasterGrid.append($bcRight);
}

// 3. Fix CSS
$('style').append(`
    .broadcast-grid {
        display: grid;
        grid-template-columns: 2fr 1fr;
        gap: 24px;
        align-items: start;
    }
    .chat-container {
        min-height: 400px;
        height: 500px;
        background: rgba(10, 10, 15, 0.7);
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        backdrop-filter: blur(10px);
        box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    }
    .chat-header {
        background: rgba(255, 255, 255, 0.05);
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        padding: 15px 20px;
    }
    .chat-messages {
        flex: 1;
        overflow-y: auto;
        padding: 15px;
    }
    .chat-input {
        background: rgba(255, 255, 255, 0.02);
        border-top: 1px solid rgba(255, 255, 255, 0.05);
        padding: 15px;
        display: flex;
        gap: 10px;
    }
    .chat-input input {
        background: rgba(0, 0, 0, 0.3) !important;
        border: 1px solid rgba(255, 255, 255, 0.2) !important;
    }
    @media (max-width: 1024px) {
        .broadcast-grid { grid-template-columns: 1fr; }
    }
`);

fs.writeFileSync('index.html', $.html());
console.log("Layout restructured.");
