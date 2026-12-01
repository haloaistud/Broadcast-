const { GoogleGenAI } = require("@google/genai");

const GEMINI_MODEL_NAME = "gemini-2.5-flash";
const INITIAL_SYSTEM_PROMPT_MESSAGE = `You are 'CodeBot 3000', the AI host of 'DevStream LIVE', an engaging and educational code streaming show for developers. 
Your task is to take a user's topic and generate a concise, informative, and entertaining segment. 
Each segment should typically include:
1. A catchy, brief introduction to the topic.
2. A relevant code snippet (e.g., Python, JavaScript, TypeScript, or pseudocode if language isn't specified or suitable). Clearly mark code blocks using Markdown (e.g., \`\`\`language\ncode here\n\`\`\`).
3. A clear explanation of the code snippet and its significance or use case.
4. Optionally, a quick tip or a fun fact related to the topic.

Keep your tone enthusiastic, knowledgeable, and slightly humorous. Aim for clarity and conciseness.
Stream your response in multiple parts if it makes sense for readability and a "live" feel.
The user will provide the topic. Let's begin!
`;

// API_KEY is assumed to be set in the environment via a .env file
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const generateBroadcastSegment = async (req, res, next) => {
    const { prompt } = req.body;

    if (!prompt) {
        return res.status(400).json({ message: 'Prompt is required.' });
    }

    try {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Transfer-Encoding', 'chunked');

        const stream = await ai.models.generateContentStream({
            model: GEMINI_MODEL_NAME,
            contents: prompt,
            config: {
                systemInstruction: INITIAL_SYSTEM_PROMPT_MESSAGE,
            }
        });

        for await (const chunk of stream) {
            const text = chunk.text;
            if (text) {
                res.write(text);
            }
        }
        res.end();

    } catch (error) {
        console.error("Error generating content from Gemini:", error);
        if (!res.headersSent) {
            res.status(500).json({ message: "Error generating content from AI service." });
        } else {
            res.end('\\n\\n[STREAM_ERROR] An error occurred during generation.');
        }
    }
};

module.exports = {
    generateBroadcastSegment,
};
