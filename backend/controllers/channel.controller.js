
const Channel = require('../models/channel.model');
const Episode = require('../models/episode.model'); // For fetching episodes with channel
const User = require('../models/user.model');

// @desc    Create a new channel
// @route   POST /api/channels
// @access  Private (Broadcaster or Admin)
const createChannel = async (req, res, next) => {
    const { name, description, category, scheduleInfo, status } = req.body;
    try {
        if (!name || !description) {
            res.status(400);
            throw new Error('Name and description are required for a channel.');
        }

        const channelExists = await Channel.findOne({ name });
        if (channelExists) {
            res.status(400);
            throw new Error('A channel with this name already exists.');
        }
        
        let coverImageUrl = '/uploads/covers/default-channel.png';
        if (req.file) { // 'coverImage' is the field name in multer upload
            coverImageUrl = `/uploads/covers/${req.file.filename}`;
        }

        const channel = await Channel.create({
            name,
            description,
            category: category || 'General',
            broadcaster: req.user.id, // from protect middleware
            scheduleInfo: scheduleInfo || '',
            status: status || 'offline',
            coverImageUrl
        });

        res.status(201).json(channel);
    } catch (error) {
        next(error);
    }
};

// @desc    Get all channels
// @route   GET /api/channels
// @access  Public
const getAllChannels = async (req, res, next) => {
    try {
        // TODO: Implement pagination, filtering, sorting
        const channels = await Channel.find({})
            .populate('broadcaster', 'username avatarUrl') // Populate broadcaster's public info
            .sort({ createdAt: -1 }); // Sort by newest first
        res.json(channels);
    } catch (error) {
        next(error);
    }
};

// @desc    Get a single channel by ID
// @route   GET /api/channels/:id
// @access  Public
const getChannelById = async (req, res, next) => {
    try {
        const channel = await Channel.findById(req.params.id)
            .populate('broadcaster', 'username avatarUrl');

        if (channel) {
            // Optionally, fetch recent episodes for this channel
            const episodes = await Episode.find({ channel: channel._id })
                .sort({ publishedAt: -1 })
                .limit(10); // Get latest 10 episodes
            
            // It's common to return related data. Adjust based on frontend needs.
            res.json({ ...channel.toObject(), episodes }); 
        } else {
            res.status(404);
            throw new Error('Channel not found');
        }
    } catch (error) {
        next(error);
    }
};

// @desc    Update a channel
// @route   PUT /api/channels/:id
// @access  Private (Owner Broadcaster or Admin)
const updateChannel = async (req, res, next) => {
    try {
        const channel = await Channel.findById(req.params.id);

        if (!channel) {
            res.status(404);
            throw new Error('Channel not found');
        }

        // Check if the logged-in user is the broadcaster of this channel or an admin
        if (channel.broadcaster.toString() !== req.user.id && req.user.role !== 'admin') {
            res.status(403); // Forbidden
            throw new Error('User not authorized to update this channel');
        }

        channel.name = req.body.name || channel.name;
        channel.description = req.body.description || channel.description;
        channel.category = req.body.category || channel.category;
        channel.status = req.body.status || channel.status;
        channel.scheduleInfo = req.body.scheduleInfo || channel.scheduleInfo;

        if (req.file) { // If a new cover image is uploaded
            channel.coverImageUrl = `/uploads/covers/${req.file.filename}`;
        }

        const updatedChannel = await channel.save();
        res.json(updatedChannel);
    } catch (error) {
        if (error.code === 11000) { // Duplicate key error for name
            res.status(400);
            next(new Error('Channel name already exists.'));
        } else {
            next(error);
        }
    }
};

// @desc    Delete a channel
// @route   DELETE /api/channels/:id
// @access  Private (Owner Broadcaster or Admin)
const deleteChannel = async (req, res, next) => {
    try {
        const channel = await Channel.findById(req.params.id);

        if (!channel) {
            res.status(404);
            throw new Error('Channel not found');
        }

        if (channel.broadcaster.toString() !== req.user.id && req.user.role !== 'admin') {
            res.status(403);
            throw new Error('User not authorized to delete this channel');
        }

        // TODO: Decide what to do with episodes of this channel. Delete them? Or orphan them?
        // Example: await Episode.deleteMany({ channel: channel._id });
        
        await channel.deleteOne(); // or channel.remove() in older Mongoose
        res.json({ message: 'Channel removed successfully' });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createChannel,
    getAllChannels,
    getChannelById,
    updateChannel,
    deleteChannel,
};
