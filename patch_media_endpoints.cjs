const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

// Replace the /api/ai/script endpoint
const oldScriptEndpoint = `app.post('/api/ai/script', async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
        
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash",
            contents: prompt,
            config: {
                systemInstruction: "You are a creative scriptwriter. Generate an outline or script for a broadcast stream.",
            }
        });
        
        res.json({ script: response.text });
    } catch (e) {
        console.error("AI Script error:", e);
        res.status(500).json({ error: "Failed to generate script" });
    }
});`;

const newScriptEndpoint = `app.post('/api/ai/script', async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
        
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash",
            contents: prompt,
            config: {
                systemInstruction: "You are a creative scriptwriter. Generate an outline or script for a broadcast stream. Use up to date information.",
                tools: [{ googleSearch: {} }]
            }
        });
        
        let script = response.text;
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (chunks && chunks.length > 0) {
            script += "\\n\\n--- Sources ---\\n";
            chunks.forEach((c, i) => {
                if (c.web) script += \`[\${i + 1}] \${c.web.title}: \${c.web.uri}\\n\`;
            });
        }
        
        res.json({ script });
    } catch (e) {
        console.error("AI Script error:", e);
        res.status(500).json({ error: "Failed to generate script" });
    }
});

app.post('/api/ai/image', async (req, res) => {
    try {
        const { prompt, size } = req.body;
        if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
        
        const response = await ai.models.generateImages({
            model: 'gemini-3-pro-image-preview',
            prompt: prompt,
            config: {
                numberOfImages: 1,
                aspectRatio: '16:9',
                imageSize: size || '1K' // 1K, 2K, 4K
            }
        });
        
        const base64Image = response.generatedImages[0].image.imageBytes;
        res.json({ image: \`data:image/jpeg;base64,\${base64Image}\` });
    } catch (e) {
        console.error("AI Image error:", e);
        res.status(500).json({ error: "Failed to generate image" });
    }
});

app.post('/api/ai/video', async (req, res) => {
    try {
        const { prompt, imageBase64, aspectRatio } = req.body;
        if (!imageBase64) return res.status(400).json({ error: 'Image is required' });
        
        const cleanBase64 = imageBase64.replace(/^data:image\\/[a-z]+;base64,/, "");
        const op = await ai.models.generateVideos({
            model: 'veo-3.1-fast-generate-preview',
            prompt: prompt || 'Animate this image',
            image: {
                imageBytes: cleanBase64,
                mimeType: 'image/jpeg'
            },
            config: {
                numberOfVideos: 1,
                resolution: '720p',
                aspectRatio: aspectRatio || '16:9'
            }
        });
        
        res.json({ operationName: op.name });
    } catch (e) {
        console.error("AI Video error:", e);
        res.status(500).json({ error: "Failed to start video generation" });
    }
});

// For simplicity, poll/download in one endpoint
import { GenerateVideosOperation } from '@google/genai';
app.post('/api/ai/video-status', async (req, res) => {
    try {
        const { operationName } = req.body;
        const op = new GenerateVideosOperation();
        op.name = operationName;
        const updated = await ai.operations.getVideosOperation({ operation: op });
        if (updated.done) {
            const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
            res.json({ done: true, uri });
        } else {
            res.json({ done: false });
        }
    } catch (e) {
         console.error("AI Video Status error:", e);
         res.status(500).json({ error: "Failed to check status" });
    }
});`;

ts = ts.replace(oldScriptEndpoint, newScriptEndpoint);
fs.writeFileSync('server.ts', ts);
