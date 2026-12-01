const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldChatStyle = `.chat-message { margin-bottom: 12px; padding: 12px 16px; border-radius: 15px; background: var(--glass-bg); backdrop-filter: blur(10px); border: 1px solid var(--light-gray); }`;
const newChatStyle = `.chat-message { margin-bottom: 12px; padding: 12px 16px; border-radius: 15px; background: var(--glass-bg); backdrop-filter: blur(10px); border: 1px solid var(--light-gray); animation: slideInUp 0.3s ease forwards; } @keyframes slideInUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }`;

html = html.replace(oldChatStyle, newChatStyle);
fs.writeFileSync('index.html', html);
