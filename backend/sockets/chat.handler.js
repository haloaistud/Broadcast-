
const Message = require('../models/message.model');
const User = require('../models/user.model'); // To fetch user details
const jwt = require('jsonwebtoken');


// Helper to authenticate socket connection via JWT
async function authenticateSocket(socket, next) {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];

    if (token) {
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id).select('username avatarUrl role');
            if (user) {
                socket.user = user; // Attach user to socket object
                return next();
            }
            return next(new Error('Authentication error: User not found.'));
        } catch (error) {
            console.error('Socket authentication error:', error.message);
            return next(new Error('Authentication error: Token is invalid.'));
        }
    }
    // Allow unauthenticated connections for viewing chat, but restrict sending messages
    // Or, enforce authentication for all chat interactions:
    // return next(new Error('Authentication error: No token provided.'));
    console.log(`Socket ${socket.id} connected without authentication token.`);
    socket.user = null; // Mark as unauthenticated explicitly
    next();
}


module.exports = (io) => {
    io.use(authenticateSocket); // Apply middleware to all incoming connections

    io.on('connection', (socket) => {
        console.log(`User ${socket.user ? socket.user.username : 'Guest (' + socket.id + ')'} connected.`);

        socket.on('joinRoom', async ({ channelId }) => {
            if (!channelId) {
                socket.emit('chatError', { message: 'Channel ID is required to join room.' });
                return;
            }
            socket.join(channelId);
            console.log(`User ${socket.user ? socket.user.username : socket.id} joined room: ${channelId}`);

            try {
                const pastMessages = await Message.find({ channel: channelId })
                    .sort({ timestamp: -1 }) // Get newest first for limit, then reverse for display
                    .limit(50)
                    .populate('user', 'username avatarUrl') // Populate sender's public info
                    .lean(); // Use lean for performance
                socket.emit('loadMessages', pastMessages.reverse()); // Send oldest of the batch first
            } catch (error) {
                console.error(`Error loading messages for room ${channelId}:`, error);
                socket.emit('chatError', { message: 'Could not load past messages.' });
            }
            
            // Announce to others in the room (optional)
            // if (socket.user) {
            //    socket.to(channelId).emit('userJoined', { userId: socket.user._id, username: socket.user.username });
            // }
        });

        socket.on('sendMessage', async ({ channelId, text }) => {
            if (!socket.user) { // Only authenticated users can send messages
                socket.emit('chatError', { message: 'You must be logged in to send messages.' });
                return;
            }
            if (!channelId || !text || !text.trim()) {
                socket.emit('chatError', { message: 'Channel ID and message text are required.' });
                return;
            }

            try {
                const message = new Message({
                    text: text.trim(),
                    user: socket.user._id,
                    channel: channelId,
                });
                await message.save();

                // Populate user details for the emitted message
                const populatedMessage = {
                    _id: message._id,
                    text: message.text,
                    timestamp: message.timestamp,
                    user: { // Send only necessary public info
                        _id: socket.user._id,
                        username: socket.user.username,
                        avatarUrl: socket.user.avatarUrl
                    },
                    channel: message.channel
                };

                io.to(channelId).emit('newMessage', populatedMessage);
            } catch (error) {
                console.error('Error sending message:', error);
                socket.emit('chatError', { message: 'Could not send message. Please try again.' });
            }
        });

        socket.on('typing', ({ channelId, isTyping }) => {
            if (socket.user && channelId) { // Only broadcast if user is authenticated and in a room
                socket.to(channelId).emit('userTyping', {
                    userId: socket.user._id,
                    username: socket.user.username,
                    isTyping
                });
            }
        });

        socket.on('leaveRoom', ({ channelId }) => {
            if(channelId){
                socket.leave(channelId);
                console.log(`User ${socket.user ? socket.user.username : socket.id} left room: ${channelId}`);
                // Optional: Announce user leaving
                // if (socket.user) {
                //    socket.to(channelId).emit('userLeft', { userId: socket.user._id, username: socket.user.username });
                // }
            }
        });

        socket.on('disconnect', () => {
            console.log(`User ${socket.user ? socket.user.username : 'Guest (' + socket.id + ')'} disconnected.`);
            // Socket.IO automatically handles leaving rooms on disconnect.
            // You can add custom logic here if needed, e.g., update presence status.
        });
    });
};
