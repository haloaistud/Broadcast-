const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const regex = /\/\/ AI Builder Script Generation[\s\S]*?res\.status\(500\)\.json\({ error: 'Generation failed' }\);\s*}\s*}\);/;

const newEndpoints = `// AI Builder Script Generation
app.post('/api/ai/script', async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
        
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash",
            contents: \`Write a short, engaging broadcast script for a streamer about this topic: "\${prompt}". Include stage directions in brackets like [smiles]. Keep it under 150 words.\`,
            config: {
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
    } catch (e: any) {
        console.error("Script generation failed:", e);
        res.status(500).json({ error: 'Generation failed' });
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
    } catch (e: any) {
        console.error("AI Image error:", e);
        res.status(500).json({ error: "Failed to generate image" });
    }
});

import { GenerateVideosOperation } from '@google/genai';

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
    } catch (e: any) {
        console.error("AI Video error:", e);
        res.status(500).json({ error: "Failed to start video generation" });
    }
});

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
    } catch (e: any) {
         console.error("AI Video Status error:", e);
         res.status(500).json({ error: "Failed to check status" });
    }
});`;

ts = ts.replace(regex, newEndpoints);
fs.writeFileSync('server.ts', ts);
