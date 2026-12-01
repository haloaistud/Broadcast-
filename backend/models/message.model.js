
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const messageSchema = new mongoose.Schema({
    text: {
        type: String,
        required: [true, 'Message text cannot be empty'],
        trim: true,
        maxlength: [1000, 'Message text cannot exceed 1000 characters']
    },
    user: { // Sender
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    channel: { // The channel/room this message belongs to
        type: Schema.Types.ObjectId,
        ref: 'Channel',
        required: true
    },
    timestamp: {
        type: Date,
        default: Date.now
    }
}, { timestamps: { createdAt: 'timestamp', updatedAt: false } }); // Only use timestamp as createdAt

// Index for quickly fetching messages for a channel, sorted by time
messageSchema.index({ channel: 1, timestamp: -1 });

module.exports = mongoose.model('Message', messageSchema);
