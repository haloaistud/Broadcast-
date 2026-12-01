const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const jsInjection = `
        socket.on('serverError', ({ message }) => {
            showNotification(message, 'error');
        });

        // WebRTC Signaling listeners`;

html = html.replace('        // WebRTC Signaling listeners', jsInjection);
fs.writeFileSync('index.html', html);
