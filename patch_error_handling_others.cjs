const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const replacements = [
    {
        oldStr: `socket.on('watch-stream', ({ broadcasterId }) => {`,
        newStr: `socket.on('watch-stream', safeHandler(async ({ broadcasterId }) => {`
    },
    {
        oldStr: `console.log(\`\${socket.id} is now watching \${broadcasterId}\`);
        }
    });`,
        newStr: `console.log(\`\${socket.id} is now watching \${broadcasterId}\`);
        }
    }));`
    },
    {
        oldStr: `socket.on('createPoll', ({ question, options }) => {`,
        newStr: `socket.on('createPoll', safeHandler(async ({ question, options }) => {`
    },
    {
        oldStr: `io.emit('newMessage', { username: 'SYSTEM', text: \`🗳️ A new poll has been started: "\${question}"\`, type: 'system' });
        }
    });`,
        newStr: `io.emit('newMessage', { username: 'SYSTEM', text: \`🗳️ A new poll has been started: "\${question}"\`, type: 'system' });
        }
    }));`
    },
    {
        oldStr: `socket.on('submitVote', ({ optionIndex }) => {`,
        newStr: `socket.on('submitVote', safeHandler(async ({ optionIndex }) => {`
    },
    {
        oldStr: `io.emit('updateVotes', activePoll);
        }
    });`,
        newStr: `io.emit('updateVotes', activePoll);
        }
    }));`
    },
    {
        oldStr: `socket.on('closePoll', () => {`,
        newStr: `socket.on('closePoll', safeHandler(async () => {`
    },
    {
        oldStr: `io.emit('newMessage', { username: 'SYSTEM', text: 'The poll has been closed.', type: 'system' });
        }
    });`,
        newStr: `io.emit('newMessage', { username: 'SYSTEM', text: 'The poll has been closed.', type: 'system' });
        }
    }));`
    },
    {
        oldStr: `socket.on('sendEmoji', ({ emoji }) => {`,
        newStr: `socket.on('sendEmoji', safeHandler(async ({ emoji }) => {`
    },
    {
        oldStr: `io.emit('newEmoji', { emoji, id: Math.random().toString(36).substr(2, 9) });
    });`,
        newStr: `io.emit('newEmoji', { emoji, id: Math.random().toString(36).substr(2, 9) });
    }));`
    },
    {
        oldStr: `socket.on('adminAction', ({ action, targetId }) => {`,
        newStr: `socket.on('adminAction', safeHandler(async ({ action, targetId }) => {`
    },
    {
        oldStr: `io.emit('newMessage', { username: 'SYSTEM', text: \`⭐ A user was promoted to Broadcaster tier.\`, type: 'system' });
        }
    });`,
        newStr: `io.emit('newMessage', { username: 'SYSTEM', text: \`⭐ A user was promoted to Broadcaster tier.\`, type: 'system' });
        }
    }));`
    }
];

for (const r of replacements) {
    if (ts.includes(r.oldStr)) {
        ts = ts.replace(r.oldStr, r.newStr);
    } else {
        console.log("Could not find:", r.oldStr);
    }
}

fs.writeFileSync('server.ts', ts);
