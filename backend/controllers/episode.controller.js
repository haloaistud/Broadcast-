
const Episode = require('../models/episode.model');
const Channel = require('../models/channel.model');
const path = require('path');
const { processEpisodePipeline } = require('../services/ai.service');

// @desc    Create a new episode for a channel
// @route   POST /api/channels/:channelId/episodes
// @access  Private (Owner Broadcaster of the channel)
const createEpisode = async (req, res, next) => {
    const { title, description, publishedAt } = req.body;
    const { channelId } = req.params;

    try {
        const channel = await Channel.findById(channelId);
        if (!channel) {
            res.status(404);
            throw new Error('Channel not found');
        }

        // Authorization: Only the channel's broadcaster can add episodes
        if (channel.broadcaster.toString() !== req.user.id) {
            res.status(403);
            throw new Error('User not authorized to add episodes to this channel');
        }

        if (!req.file) {
            res.status(400);
            throw new Error('Audio file is required for an episode.');
        }
        if(!title){
            res.status(400);
            throw new Error('Episode title is required.');
        }

        const audioUrl = `/uploads/audio/${req.file.filename}`; // Relative path
        const fullFilePath = req.file.path; // Absolute path for AI processing

        const episode = await Episode.create({
            title,
            description: description || '',
            audioUrl,
            // duration, 
            channel: channelId,
            publishedAt: publishedAt || Date.now(),
            aiProcessed: false // explicit init
        });

        // --- Trigger AI Pipeline Asynchronously ---
        // We do not await this, so the user gets an immediate response
        processEpisodePipeline(episode._id, fullFilePath);

        res.status(201).json({
            ...episode.toObject(),
            message: "Episode created. AI processing started in background."
        });
    } catch (error) {
        next(error);
    }
};

// @desc    Get all episodes for a specific channel
// @route   GET /api/channels/:channelId/episodes
// @access  Public
const getEpisodesByChannel = async (req, res, next) => {
    const { channelId } = req.params;
    try {
        const channelExists = await Channel.findById(channelId);
        if (!channelExists) {
            res.status(404);
            throw new Error('Channel not found');
        }
        // Pagination could be added here
        const episodes = await Episode.find({ channel: channelId })
            .sort({ publishedAt: -1 }); // Sort by newest first
        res.json(episodes);
    } catch (error) {
        next(error);
    }
};

// @desc    Get a single episode by ID
// @route   GET /api/episodes/:id
// @access  Public
const getEpisodeById = async (req, res, next) => {
    try {
        const episode = await Episode.findById(req.params.id)
            .populate('channel', 'name coverImageUrl broadcaster') // Populate basic channel info
            .populate({ // Populate broadcaster info from channel
                path: 'channel',
                populate: {
                    path: 'broadcaster',
                    select: 'username avatarUrl'
                }
            });


        if (episode) {
            res.json(episode);
        } else {
            res.status(404);
            throw new Error('Episode not found');
        }
    } catch (error) {
        next(error);
    }
};

// @desc    Update an episode
// @route   PUT /api/episodes/:id
// @access  Private (Owner Broadcaster of the channel the episode belongs to)
const updateEpisode = async (req, res, next) => {
    try {
        const episode = await Episode.findById(req.params.id).populate('channel');

        if (!episode) {
            res.status(404);
            throw new Error('Episode not found');
        }
        if (!episode.channel) {
            res.status(500); // Should not happen if data is consistent
            throw new Error('Episode is not associated with a channel.');
        }

        if (episode.channel.broadcaster.toString() !== req.user.id) {
            res.status(403);
            throw new Error('User not authorized to update this episode');
        }

        episode.title = req.body.title || episode.title;
        episode.description = req.body.description || episode.description;
        episode.publishedAt = req.body.publishedAt || episode.publishedAt;
        
        // Manual override of AI fields if needed
        if (req.body.summary) episode.summary = req.body.summary;
        if (req.body.tags) episode.topics = req.body.tags;

        const updatedEpisode = await episode.save();
        res.json(updatedEpisode);
    } catch (error) {
        next(error);
    }
};

// @desc    Delete an episode
// @route   DELETE /api/episodes/:id
// @access  Private (Owner Broadcaster or Admin)
const deleteEpisode = async (req, res, next) => {
    try {
        const episode = await Episode.findById(req.params.id).populate('channel');

        if (!episode) {
            res.status(404);
            throw new Error('Episode not found');
        }
        if (!episode.channel) {
            res.status(500);
            throw new Error('Episode is not associated with a channel.');
        }
        
        // Authorization check: either episode's channel broadcaster or an admin
        const isBroadcaster = episode.channel.broadcaster.toString() === req.user.id;
        const isAdmin = req.user.role === 'admin';

        if (!isBroadcaster && !isAdmin) {
            res.status(403);
            throw new Error('User not authorized to delete this episode');
        }
        
        await episode.deleteOne();
        res.json({ message: 'Episode removed successfully' });
    } catch (error) {
        next(error);
    }
};


module.exports = {
    createEpisode,
    getEpisodesByChannel,
    getEpisodeById,
    updateEpisode,
    deleteEpisode,
};
