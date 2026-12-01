
const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenAI } = require("@google/genai");
const axios = require('axios');
const Episode = require('../models/episode.model');

// Initialize AI Clients
// Note: Keys are loaded from process.env as per best practices

// 1. OpenAI for Whisper Transcription
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY, 
});

// 2. Anthropic Claude for Content Analysis
const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY, 
});

// 3. Google Gemini for Moderation
const googleAI = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY 
});

// 4. Hugging Face for Sentiment
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HF_SENTIMENT_URL = "https://api-inference.huggingface.co/models/distilbert-base-uncased-finetuned-sst-2-english";

/**
 * Transcribes audio using OpenAI Whisper
 */
const transcribeAudio = async (filePath) => {
    try {
        const transcription = await openai.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: "whisper-1",
            response_format: "text",
        });
        return transcription;
    } catch (error) {
        console.error("OpenAI Transcription Error:", error.message);
        throw error;
    }
};

/**
 * Analyzes text using Anthropic Claude (Summary, Topics, SEO)
 */
const analyzeContent = async (transcript) => {
    try {
        const prompt = `
        Analyze the following podcast transcript:
        "${transcript.substring(0, 15000)}..." [truncated if too long]

        Please provide a response in JSON format with the following fields:
        1. "summary": A concise 2-3 sentence summary.
        2. "topics": An array of 5-10 relevant topic tags.
        3. "seoDescription": A 160-character optimized description for search engines.
        `;

        const msg = await anthropic.messages.create({
            model: "claude-3-opus-20240229", // or claude-3-sonnet-20240229
            max_tokens: 1024,
            system: "You are an expert podcast content strategist and SEO specialist.",
            messages: [{ role: "user", content: prompt }],
        });

        // Extract JSON from response (handling potential text wrapping)
        const content = msg.content[0].text;
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
        }
        return { summary: content, topics: [], seoDescription: "" };

    } catch (error) {
        console.error("Anthropic Analysis Error:", error.message);
        return { summary: "Analysis unavailable.", topics: [], seoDescription: "" };
    }
};

/**
 * Moderates content using Google Gemini
 */
const moderateContent = async (transcript) => {
    try {
        const response = await googleAI.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Please analyze the following text for safety. 
            Text: "${transcript.substring(0, 5000)}..."
            
            Return a JSON object with:
            - isSafe: boolean
            - reason: string (if unsafe, explain why, otherwise empty)
            - categories: string[] (e.g., "hate_speech", "harassment") if applicable.`,
            config: {
                responseMimeType: "application/json"
            }
        });

        const resultText = response.text;
        return JSON.parse(resultText);
    } catch (error) {
        console.error("Gemini Moderation Error:", error.message);
        // Fail open or closed depending on policy. Here we fail open with warning.
        return { isSafe: true, reason: "Moderation service unavailable" };
    }
};

/**
 * Analyzes sentiment using Hugging Face
 */
const analyzeSentiment = async (text) => {
    try {
        const response = await axios.post(
            HF_SENTIMENT_URL,
            { inputs: text.substring(0, 512) }, // Limit for this specific model
            { headers: { Authorization: `Bearer ${HF_API_KEY}` } }
        );
        
        // HF usually returns [[{label: 'POSITIVE', score: 0.9}]]
        const results = response.data[0]; 
        // Find highest score
        if (Array.isArray(results)) {
            const best = results.reduce((prev, current) => (prev.score > current.score) ? prev : current);
            return { label: best.label, score: best.score };
        }
        return { label: 'UNKNOWN', score: 0 };
    } catch (error) {
        console.error("Hugging Face Sentiment Error:", error.message);
        return { label: 'UNKNOWN', score: 0 };
    }
};

/**
 * Main Pipeline function to process an episode
 */
const processEpisodePipeline = async (episodeId, filePath) => {
    console.log(`[AI Pipeline] Starting processing for Episode ${episodeId}`);
    
    try {
        // 1. Transcribe
        const transcript = await transcribeAudio(filePath);
        console.log(`[AI Pipeline] Transcription complete for ${episodeId}`);

        // 2. Parallel Processing
        const [analysis, moderation, sentiment] = await Promise.all([
            analyzeContent(transcript),
            moderateContent(transcript),
            analyzeSentiment(transcript)
        ]);

        console.log(`[AI Pipeline] Analysis complete for ${episodeId}`);

        // 3. Update Database
        await Episode.findByIdAndUpdate(episodeId, {
            transcript: transcript,
            summary: analysis.summary,
            topics: analysis.topics || [],
            seoDescription: analysis.seoDescription,
            isSafe: moderation.isSafe,
            moderationReason: moderation.reason || '',
            sentiment: sentiment,
            aiProcessed: true
        });

        console.log(`[AI Pipeline] Episode ${episodeId} updated successfully.`);

    } catch (error) {
        console.error(`[AI Pipeline] Failed to process episode ${episodeId}:`, error);
        // Optionally update status to error state
    }
};

module.exports = {
    processEpisodePipeline
};
