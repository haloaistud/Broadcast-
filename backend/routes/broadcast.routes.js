const express = require('express');
const router = express.Router();
const { generateBroadcastSegment } = require('../controllers/broadcast.controller');

// This route is public-facing as it's a core feature of the app.
// If it needed to be restricted (e.g., to logged-in users), we would add the `protect` middleware.

// @route   POST /api/broadcast/generate
router.post('/generate', generateBroadcastSegment);

module.exports = router;
