const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

html = html.replace(
    "document.getElementById('aiVideoDisplay').src = data.uri;",
    "document.getElementById('aiVideoDisplay').src = '/api/ai/video-download?operationName=' + encodeURIComponent(operationName);"
);

fs.writeFileSync('index.html', html);
