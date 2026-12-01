const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const oldConnection = `io.on('connection', (socket) => {
    userCounter++;`;

const newConnection = `io.on('connection', (socket) => {
    userCounter++;
    
    // Helper for error handling protocol
    const safeHandler = (handler) => {
        return async (...args) => {
            try {
                await handler(...args);
            } catch (error) {
                console.error(\`[Error in socket handler]:\`, error);
                socket.emit('serverError', { 
                    message: error.message || 'An unexpected error occurred processing your request.',
                    code: 'INTERNAL_ERROR'
                });
            }
        };
    };
`;

ts = ts.replace(oldConnection, newConnection);

const oldSendMessage = `    socket.on('sendMessage', async ({ text }) => {`;
const newSendMessage = `    socket.on('sendMessage', safeHandler(async ({ text }) => {`;
ts = ts.replace(oldSendMessage, newSendMessage);

const oldAiCatch = `            } catch (error) {
                console.error("AI automated chat response failed:", error);
            }
        }
    });`;
const newAiCatch = `            } catch (error) {
                console.error("AI automated chat response failed:", error);
                // Propagate the error so safeHandler can catch it if needed, or handle locally
                throw new Error("AI service temporarily unavailable.");
            }
        }
    }));`;
ts = ts.replace(oldAiCatch, newAiCatch);

const oldStartStream = `    socket.on('start-stream', () => {`;
const newStartStream = `    socket.on('start-stream', safeHandler(async () => {`;
ts = ts.replace(oldStartStream, newStartStream);

const oldStartEnd = `        console.log(\`Stream started by broadcaster \${socket.id}\`);
    });`;
const newStartEnd = `        console.log(\`Stream started by broadcaster \${socket.id}\`);
    }));`;
ts = ts.replace(oldStartEnd, newStartEnd);

const oldStopStream = `    socket.on('stop-stream', () => {`;
const newStopStream = `    socket.on('stop-stream', safeHandler(async () => {`;
ts = ts.replace(oldStopStream, newStopStream);

const oldStopEnd = `        }
    });`;
const newStopEnd = `        }
    }));`;
// Since there are multiple `    });` we must be careful with replace
fs.writeFileSync('server.ts', ts);
