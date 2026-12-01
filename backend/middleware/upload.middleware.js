
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOAD_BASE_PATH = process.env.UPLOAD_PATH || 'uploads';

// Ensure base upload directory exists
const baseDir = path.join(__dirname, '..', UPLOAD_BASE_PATH);
if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
}

// Ensure specific directories exist
const audioDir = path.join(baseDir, 'audio');
const avatarDir = path.join(baseDir, 'avatars');
const coverDir = path.join(baseDir, 'covers');

if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir, { recursive: true });
if (!fs.existsSync(coverDir)) fs.mkdirSync(coverDir, { recursive: true });

const createStorage = (subfolder) => multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(baseDir, subfolder));
    },
    filename: (req, file, cb) => {
        // Sanitize filename to prevent directory traversal or other issues
        const safeOriginalName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '');
        cb(null, `${Date.now()}-${safeOriginalName}`);
    }
});

const audioStorage = createStorage('audio');
const avatarStorage = createStorage('avatars');
const coverStorage = createStorage('covers');


const audioFileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('audio/')) {
        cb(null, true);
    } else {
        cb(new Error('Not an audio file! Only audio files are allowed.'), false);
    }
};

const imageFileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Not an image file! Only image files (JPEG, PNG, GIF) are allowed.'), false);
    }
};

const audioUpload = multer({
    storage: audioStorage,
    fileFilter: audioFileFilter,
    limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit for audio files
});

const avatarUpload = multer({
    storage: avatarStorage,
    fileFilter: imageFileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit for avatars
});

const coverUpload = multer({
    storage: coverStorage,
    fileFilter: imageFileFilter,
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit for covers
});

module.exports = { audioUpload, avatarUpload, coverUpload };
