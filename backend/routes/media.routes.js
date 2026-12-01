
const express = require('express');
const path = require('path');
const fs = require('fs');
const router = express.Router();

const UPLOAD_BASE_PATH = process.env.UPLOAD_PATH || 'uploads';
const uploadsDir = path.join(__dirname, '..', UPLOAD_BASE_PATH);


// Basic audio streaming with range request support
router.get('/audio/:filename', (req, res, next) => {
    const filename = req.params.filename;
    // Basic sanitization: prevent directory traversal
    if (filename.includes('..') || filename.includes('/')) {
        return res.status(400).send('Invalid filename.');
    }

    const filePath = path.join(uploadsDir, 'audio', filename);

    fs.stat(filePath, (err, stat) => {
        if (err) {
            if (err.code === 'ENOENT') {
                return res.status(404).send('Audio file not found.');
            }
            return next(err); // Pass other errors to global error handler
        }

        const fileSize = stat.size;
        const range = req.headers.range;
        const mimeType = 'audio/mpeg'; // Generic, adjust if you store various audio types

        if (range) {
            const parts = range.replace(/bytes=/, "").split("-");
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

            if (start >= fileSize || end >= fileSize || start > end) {
                res.status(416).set('Content-Range', `bytes */${fileSize}`); // Range Not Satisfiable
                return res.end();
            }

            const chunksize = (end - start) + 1;
            const file = fs.createReadStream(filePath, { start, end });
            const head = {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunksize,
                'Content-Type': mimeType,
            };
            res.writeHead(206, head); // Partial Content
            file.pipe(res);
        } else {
            const head = {
                'Content-Length': fileSize,
                'Content-Type': mimeType,
            };
            res.writeHead(200, head); // OK
            fs.createReadStream(filePath).pipe(res);
        }
    });
});

// Serve avatars and covers directly using express.static for simplicity
// These are typically smaller files and don't need complex range handling.
// Note: express.static is already configured for the parent '/uploads' in server.js,
// so these specific routes might be redundant if that top-level static serving is active.
// However, having explicit routes here can be clearer.
// If /uploads is already static, accessing /uploads/avatars/file.png would work.
// If you want distinct /media/avatars and /media/covers:

// router.use('/avatars', express.static(path.join(uploadsDir, 'avatars')));
// router.use('/covers', express.static(path.join(uploadsDir, 'covers')));
// This is fine if UPLOAD_PATH is already served by app.use('/uploads', express.static(...)) in server.js
// If not, then the above lines are needed.
// Given app.use('/uploads', ...) in server.js, accessing files directly like
// `http://localhost:5000/uploads/avatars/your-avatar.png` will work.
// This /media route is mostly for demonstrating the audio streaming part.
// The frontend would use URLs like /uploads/avatars/filename.png for images.

module.exports = router;
