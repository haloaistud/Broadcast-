
const express = require('express');
const router = express.Router();
const {
    createChannel,
    getAllChannels,
    getChannelById,
    updateChannel,
    deleteChannel,
} = require('../controllers/channel.controller');
const {
    createEpisode,
    getEpisodesByChannel,
    // getEpisodeById, // Individual episode routes are in episode.routes.js
    // updateEpisode,
    // deleteEpisode,
} = require('../controllers/episode.controller');

const { protect, authorizeRoles } = require('../middleware/auth.middleware');
const { audioUpload, coverUpload } = require('../middleware/upload.middleware');

// === Channel Routes ===

// @route   POST /api/channels
// @access  Private (Broadcaster, Admin) - Create a new channel
router.post('/', protect, authorizeRoles('broadcaster', 'admin'), coverUpload.single('coverImage'), createChannel);

// @route   GET /api/channels
// @access  Public - Get all channels
router.get('/', getAllChannels);

// @route   GET /api/channels/:id
// @access  Public - Get a single channel by ID
router.get('/:id', getChannelById);

// @route   PUT /api/channels/:id
// @access  Private (Owner Broadcaster, Admin) - Update a channel
router.put('/:id', protect, authorizeRoles('broadcaster', 'admin'), coverUpload.single('coverImage'), updateChannel);

// @route   DELETE /api/channels/:id
// @access  Private (Owner Broadcaster, Admin) - Delete a channel
router.delete('/:id', protect, authorizeRoles('broadcaster', 'admin'), deleteChannel);


// === Episodes within a Channel Routes ===

// @route   POST /api/channels/:channelId/episodes
// @access  Private (Owner Broadcaster) - Create new episode for this channel
router.post('/:channelId/episodes', protect, authorizeRoles('broadcaster'), audioUpload.single('audioFile'), createEpisode);

// @route   GET /api/channels/:channelId/episodes
// @access  Public - Get all episodes for this channel
router.get('/:channelId/episodes', getEpisodesByChannel);


module.exports = router;
