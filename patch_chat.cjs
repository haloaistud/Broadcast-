const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldChatLogic = `                let badgeClass = 'text-indigo-300 font-semibold';
                if (type === 'broadcaster') {
                    badgeClass = 'text-rose-400 font-bold';
                } else if (type === 'system') {`;

const newChatLogic = `                let badgeClass = 'text-indigo-300 font-semibold';
                let customStyle = '';
                if (type === 'broadcaster') {
                    badgeClass = 'font-bold';
                    customStyle = 'style="color: var(--live-color);"';
                } else if (type === 'system') {`;

const oldInnerHtml = `                div.innerHTML = \`
                    <div class="flex items-baseline gap-2 mb-1">
                        <span class="\${badgeClass}">\${username}</span>`;

const newInnerHtml = `                div.innerHTML = \`
                    <div class="flex items-baseline gap-2 mb-1">
                        <span class="\${badgeClass}" \${customStyle}>\${username}</span>`;

html = html.replace(oldChatLogic, newChatLogic);
html = html.replace(oldInnerHtml, newInnerHtml);

fs.writeFileSync('index.html', html);
