const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const target = `    } catch (e: any) {
         console.error("AI Video Status error:", e);
         res.status(500).json({ error: "Failed to check status" });
    }
});`;

const newEndpoint = `    } catch (e: any) {
         console.error("AI Video Status error:", e);
         res.status(500).json({ error: "Failed to check status" });
    }
});

app.get('/api/ai/video-download', async (req, res) => {
    try {
        const { operationName } = req.query;
        if (!operationName) return res.status(400).send('Missing operation name');
        
        const op = new GenerateVideosOperation();
        op.name = operationName.toString();
        const updated = await ai.operations.getVideosOperation({ operation: op });
        
        const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
        if (!uri) return res.status(404).send('Video not found or not done');
        
        const videoRes = await fetch(uri, {
            headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY }
        });
        
        res.setHeader('Content-Type', 'video/mp4');
        const nodeStream = require('stream');
        
        if (videoRes.body && videoRes.body.pipeTo) {
            // Using Web Streams API (Node 18+)
            videoRes.body.pipeTo(
                new WritableStream({
                    write(chunk) { res.write(chunk); },
                    close() { res.end(); }
                })
            );
        } else {
             // Fallback for older fetch implementations
             videoRes.body.pipe(res);
        }
    } catch (e: any) {
        console.error("AI Video Download error:", e);
        res.status(500).send('Failed to download video');
    }
});`;

ts = ts.replace(target, newEndpoint);
fs.writeFileSync('server.ts', ts);
