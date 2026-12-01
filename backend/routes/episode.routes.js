
const express = require('express');
const router = express.Router();
const {
    getEpisodeById,
    updateEpisode,
    deleteEpisode,
} = require('../controllers/episode.controller');
const { protect, authorizeRoles } = require('../middleware/auth.middleware');
// const { audioUpload } = require('../middleware/upload.middleware'); // For updating audio file if needed

// @route   GET /api/episodes/:id
// @access  Public - Get a single episode by its ID
router.get('/:id', getEpisodeById);

// @route   PUT /api/episodes/:id
// @access  Private (Owner Broadcaster) - Update an episode
// If updating audio file: audioUpload.single('audioFile')
router.put('/:id', protect, authorizeRoles('broadcaster', 'admin'), updateEpisode);


// @route   DELETE /api/episodes/:id
// @access  Private (Owner Broadcaster or Admin) - Delete an episode
router.delete('/:id', protect, authorizeRoles('broadcaster', 'admin'), deleteEpisode);

module.exports = router;
