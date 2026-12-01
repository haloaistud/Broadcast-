
const express = require('express');
const router = express.Router();
const {
    getUserProfileById,
    updateUserProfile,
    getUsers,
    deleteUser
} = require('../controllers/user.controller');
const { protect, authorizeRoles } = require('../middleware/auth.middleware');
const { avatarUpload } = require('../middleware/upload.middleware');


// @route   GET /api/users
// @access  Private/Admin - Get all users
router.get('/', protect, authorizeRoles('admin'), getUsers);

// @route   PUT /api/users/profile
// @access  Private - Update current logged-in user's profile
// Using avatarUpload.single('avatarFile') - 'avatarFile' should be the name of the form field for the file
router.put('/profile', protect, avatarUpload.single('avatarFile'), updateUserProfile);


// @route   GET /api/users/:id
// @access  Public - Get a user's profile by their ID
router.get('/:id', getUserProfileById);

// @route   DELETE /api/users/:id
// @access  Private/Admin - Delete a user
router.delete('/:id', protect, authorizeRoles('admin'), deleteUser);


module.exports = router;
