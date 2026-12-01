const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const oldAdminAction = `    socket.on('disconnect', () => {`;

const newAdminAction = `    socket.on('adminAction', ({ action, targetId }) => {
        // Here we would implement real permissions and target lookup
        console.log(\`Admin action: \${action} on \${targetId}\`);
        if (action === 'kick') {
            io.emit('newMessage', { username: 'SYSTEM', text: \`🛡️ A user was removed from the broadcast by an admin.\`, type: 'system' });
        } else if (action === 'promote') {
            io.emit('newMessage', { username: 'SYSTEM', text: \`⭐ A user was promoted to Broadcaster tier.\`, type: 'system' });
        }
    });

    socket.on('disconnect', () => {`;

ts = ts.replace(oldAdminAction, newAdminAction);

fs.writeFileSync('server.ts', ts);
