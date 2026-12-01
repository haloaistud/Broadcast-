require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const http = require('http');
const { Server } = require("socket.io");

const connectDB = require('./config/db');
const allRoutes = require('./routes'); // Combined routes from ./routes/index.js
const mediaRoutes = require('./routes/media.routes');
const errorMiddleware = require('./middleware/error.middleware');
const webrtcHandler = require('./sockets/webrtc.handler');

const app = express();

// Connect Database
connectDB();

// Middlewares
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:3000" }));
app.use(express.json()); // For parsing application/json
app.use(express.urlencoded({ extended: true })); // For parsing application/x-www-form-urlencoded

// Make uploads folder static (if serving local uploads)
app.use('/uploads', express.static(path.join(__dirname, process.env.UPLOAD_PATH || 'uploads')));


// API Routes
app.use('/api', allRoutes);
app.use('/media', mediaRoutes); // For serving static media

app.get('/', (req, res) => res.send('Superstar Podcast Hub API is running.'));


// Global Error Handler
app.use(errorMiddleware);

// HTTP Server and Socket.IO Setup
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || "http://localhost:3000",
        methods: ["GET", "POST"]
    }
});

webrtcHandler(io); // Initialize WebRTC and chat logic

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}.`);
  console.log(`Socket.IO initialized for WebRTC and chat.`);
});