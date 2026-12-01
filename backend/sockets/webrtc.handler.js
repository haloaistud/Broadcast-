// Simple in-memory state for the single stream
let streamState = {
    isLive: false,
    broadcasterId: null,
};

let userCounter = 0;

module.exports = (io) => {
    io.on('connection', (socket) => {
        // Assign a guest username for chat
        socket.username = `Guest_${++userCounter}`;
        console.log(`${socket.username} (${socket.id}) connected.`);

        socket.on('check-stream-status', () => {
            socket.emit('stream-status', streamState);
        });

        // --- Broadcaster Events ---
        socket.on('start-stream', () => {
            if (streamState.isLive) {
                // Prevent multiple broadcasters
                socket.emit('chatError', { message: 'A stream is already in progress.' });
                return;
            }
            streamState.isLive = true;
            streamState.broadcasterId = socket.id;
            socket.broadcast.emit('stream-status', streamState); // Inform everyone else
            io.emit('newMessage', { username: 'SYSTEM', text: 'A new live stream has started!', type: 'system' });
            console.log(`Stream started by broadcaster ${socket.id}`);
        });
        
        socket.on('stop-stream', () => {
            if (socket.id === streamState.broadcasterId) {
                streamState.isLive = false;
                streamState.broadcasterId = null;
                io.emit('stream-status', streamState); // Inform everyone
                io.emit('newMessage', { username: 'SYSTEM', text: 'The live stream has ended.', type: 'system' });
                console.log('Stream stopped.');
            }
        });

        // --- Viewer Events ---
        socket.on('watch-stream', ({ broadcasterId }) => {
            if (streamState.isLive && broadcasterId) {
                // Tell broadcaster about new viewer
                io.to(broadcasterId).emit('new-viewer', { viewerId: socket.id });
                console.log(`${socket.id} is now watching ${broadcasterId}`);
            }
        });
        
        // --- WebRTC Signaling Events ---
        socket.on('offer', ({ to, description }) => {
            io.to(to).emit('offer', { from: socket.id, description });
        });

        socket.on('answer', ({ to, description }) => {
            io.to(to).emit('answer', { from: socket.id, description });
        });

        socket.on('ice-candidate', ({ to, candidate }) => {
            io.to(to).emit('ice-candidate', { from: socket.id, candidate });
        });
        
        // --- Chat Events ---
        socket.on('sendMessage', ({ text }) => {
            const messageData = {
                username: socket.username,
                text: text,
                type: socket.id === streamState.broadcasterId ? 'broadcaster' : 'viewer',
            };
            io.emit('newMessage', messageData);
        });

        // --- Disconnect Handler ---
        socket.on('disconnect', () => {
            console.log(`${socket.username} (${socket.id}) disconnected.`);
            if (socket.id === streamState.broadcasterId) {
                 console.log('Broadcaster disconnected. Stopping stream.');
                 streamState.isLive = false;
                 streamState.broadcasterId = null;
                 socket.broadcast.emit('stream-status', streamState);
                 io.emit('newMessage', { username: 'SYSTEM', text: 'The broadcaster has disconnected. The stream has ended.', type: 'system' });
            } else {
                 // Inform broadcaster that a viewer left
                 if(streamState.broadcasterId) {
                     io.to(streamState.broadcasterId).emit('viewer-left', { viewerId: socket.id });
                 }
            }
        });
    });
};