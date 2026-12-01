const express = require('express');
const router = express.Router();

const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const channelRoutes = require('./channel.routes');
const episodeRoutes = require('./episode.routes');
// media.routes.js is handled separately in server.js under /media path

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/channels', channelRoutes);
router.use('/episodes', episodeRoutes);

// Example health check route for the API
router.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK', message: 'Superstar Podcast Hub API is healthy' });
});


module.exports = router;