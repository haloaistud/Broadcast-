
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const episodeSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Episode title is required'],
        trim: true,
        maxlength: [200, 'Episode title cannot exceed 200 characters']
    },
    description: {
        type: String,
        trim: true,
        maxlength: [5000, 'Episode description cannot exceed 5000 characters']
    },
    audioUrl: { // Path to the audio file relative to the UPLOAD_PATH/audio
        type: String,
        required: [true, 'Audio file URL is required']
    },
    duration: { // in seconds
        type: Number, 
    },
    channel: {
        type: Schema.Types.ObjectId,
        ref: 'Channel',
        required: true
    },
    publishedAt: {
        type: Date,
        default: Date.now
    },
    listenCount: {
        type: Number,
        default: 0
    },
    
    // --- AI Generated Fields ---
    aiProcessed: {
        type: Boolean,
        default: false
    },
    transcript: {
        type: String,
        default: ''
    },
    summary: {
        type: String, // Short summary from Claude
        default: ''
    },
    topics: [String], // Tags extracted by AI
    seoDescription: {
        type: String,
        default: ''
    },
    sentiment: {
        score: Number,
        label: String // 'POSITIVE', 'NEGATIVE', 'NEUTRAL'
    },
    isSafe: {
        type: Boolean,
        default: true
    },
    moderationReason: {
        type: String,
        default: ''
    }
}, { timestamps: true });

// Index for channel to quickly find its episodes
episodeSchema.index({ channel: 1, publishedAt: -1 });
episodeSchema.index({ title: 'text', description: 'text', topics: 'text' }); // For text search

module.exports = mongoose.model('Episode', episodeSchema);
