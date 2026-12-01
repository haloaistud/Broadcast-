
const User = require('../models/user.model');

// @desc    Get user profile by ID (public view)
// @route   GET /api/users/:id
// @access  Public
const getUserProfileById = async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id).select('-password'); // Exclude password
        if (user) {
            res.json(user);
        } else {
            res.status(404);
            throw new Error('User not found');
        }
    } catch (error) {
        next(error);
    }
};

// @desc    Update current user profile (username, bio, avatar)
// @route   PUT /api/users/profile
// @access  Private
const updateUserProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.id); // req.user from 'protect' middleware

        if (user) {
            user.username = req.body.username || user.username;
            user.bio = req.body.bio !== undefined ? req.body.bio : user.bio;

            // Handle avatar upload if a file is present
            if (req.file) {
                 // Path relative to the UPLOAD_PATH defined in server.js/upload.middleware.js
                user.avatarUrl = `/uploads/avatars/${req.file.filename}`;
            }

            // Note: Password and email changes are intentionally omitted here.
            // They should be handled in separate, dedicated endpoints for security (e.g., /api/users/change-password).

            const updatedUser = await user.save();
            
            // Return only public-safe information
            res.json({
                _id: updatedUser.id,
                username: updatedUser.username,
                email: updatedUser.email, // email is not changed but good to return for context
                role: updatedUser.role,
                avatarUrl: updatedUser.avatarUrl,
                bio: updatedUser.bio,
            });
        } else {
            res.status(404);
            throw new Error('User not found');
        }
    } catch (error) {
        // Handle potential duplicate key errors for username if changed
        if (error.code === 11000) {
            res.status(400);
            const field = Object.keys(error.keyValue)[0];
            next(new Error(`${field.charAt(0).toUpperCase() + field.slice(1)} already exists.`));
        } else {
            next(error);
        }
    }
};

// @desc    Get all users (Admin only)
// @route   GET /api/users
// @access  Private/Admin
const getUsers = async (req, res, next) => {
    try {
        // TODO: Add pagination
        const users = await User.find({}).select('-password');
        res.json(users);
    } catch (error) {
        next(error);
    }
};

// @desc    Delete user (Admin only)
// @route   DELETE /api/users/:id
// @access  Private/Admin
const deleteUser = async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        if (user) {
            // Consider what happens to user's content (channels, episodes)
            // For now, just delete the user. Add cascading deletes or re-assignments if needed.
            await user.deleteOne(); // or user.remove() in older Mongoose
            res.json({ message: 'User removed' });
        } else {
            res.status(404);
            throw new Error('User not found');
        }
    } catch (error) {
        next(error);
    }
};


module.exports = {
    getUserProfileById,
    updateUserProfile,
    getUsers,
    deleteUser
};