
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const channelSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Channel name is required'],
        unique: true,
        trim: true,
        maxlength: [100, 'Channel name cannot exceed 100 characters']
    },
    description: {
        type: String,
        required: [true, 'Channel description is required'],
        maxlength: [1000, 'Channel description cannot exceed 1000 characters']
    },
    coverImageUrl: {
        type: String,
        default: '/uploads/covers/default-channel.png' // Default channel cover
    },
    category: {
        type: String,
        default: 'General',
        trim: true
    },
    broadcaster: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    status: {
        type: String,
        enum: ['live', 'offline', 'scheduled'],
        default: 'offline'
    },
    scheduleInfo: { // e.g., "Every Monday at 8 PM EST" or a more structured object
        type: String,
        trim: true,
        default: ''
    },
    // episodes: [{ type: Schema.Types.ObjectId, ref: 'Episode' }] // Can be populated if needed
    // subscriberCount: { type: Number, default: 0 } // If tracking subscribers directly on channel
}, { timestamps: true });

// Index for broadcaster to quickly find their channels
channelSchema.index({ broadcaster: 1 });
channelSchema.index({ name: 'text', description: 'text' }); // For text search

module.exports = mongoose.model('Channel', channelSchema);
