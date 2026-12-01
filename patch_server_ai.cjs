const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const oldAiGen = `app.get('/api/analytics/platform-stats', (req, res) => {`;
const newAiGen = `// AI Builder Script Generation
app.post('/api/ai/script', async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
        
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash",
            contents: \`Write a short, engaging broadcast script for a streamer about this topic: "\${prompt}". Include stage directions in brackets like [smiles]. Keep it under 150 words.\`
        });
        
        res.json({ script: response.text });
    } catch (e: any) {
        console.error("Script generation failed:", e);
        res.status(500).json({ error: 'Generation failed' });
    }
});

app.get('/api/analytics/platform-stats', (req, res) => {`;

ts = ts.replace(oldAiGen, newAiGen);
fs.writeFileSync('server.ts', ts);
