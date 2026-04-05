import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { OpenAI } from 'openai';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const openai = process.env.OPENAI_API_KEY ? new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
}) : null;

// ── Health check (required by Render) ──────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Rewrite endpoint ────────────────────────────────────────────────────────
app.post('/api/rewrite', async (req, res) => {
  const { text, tone, format, senderName, receiverName } = req.body;

  if (!text || !tone) {
    return res.status(400).json({ error: 'Text and tone are required' });
  }

  // Fallback if no OpenAI key is set
  if (!openai) {
    console.warn('No OPENAI_API_KEY set. Returning mock response.');
    return res.json({
      variations: [
        `[MOCK ${tone}] Slightly ${tone} variation of your text. It reads better.`,
        `[MOCK ${tone}] Moderately ${tone} variation looking much more professional.`,
        `[MOCK ${tone}] Extremely ${tone} variation, achieving maximum intensity.`
      ]
    });
  }

  try {
    let prompt = `
You are an expert writing assistant. Focus on rewriting text to be polished and clear, but natural and human, like normal daily communication.

Rewrite the following text to match a "${tone}" tone.`;

    if (format === 'Email') {
      prompt = `
You are an expert writing assistant. Focus on rewriting text to be a polished, well-structured email.

Rewrite the following text to match a "${tone}" tone.
The email is from "${senderName || 'Sender'}" to "${receiverName || 'Receiver'}". Include an appropriate subject line, greeting, and sign-off.`;
    }

    prompt += `

Produce exactly 3 variations, escalating in the intensity of the "${tone}" tone. For example, variation 1 should be slightly ${tone}, variation 2 should be moderately ${tone}, and variation 3 should be extremely ${tone}.

CRITICAL INSTRUCTION: Do NOT make up, assume, or add any extra information, details, or facts that are not explicitly present in the original text. Stick strictly to the provided content and only change the tone and wording. Do not invent names or details if they are missing.

Format your response as a valid JSON array of 3 strings containing ONLY the variations.

Example format: ["First variation...", "Second variation...", "Third variation..."]

Original text:
"""
${text}
"""
    `;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'system', content: prompt }],
      temperature: 0.7,
    });

    const content = completion.choices[0].message.content.trim();

    let variations = [];
    try {
      variations = JSON.parse(content);
    } catch {
      const cleaned = content.replace(/```json/gi, '').replace(/```/gi, '').trim();
      variations = JSON.parse(cleaned);
    }

    res.json({ variations });
  } catch (error) {
    console.error('OpenAI API Error:', error);
    res.status(500).json({ error: 'Failed to rewrite text' });
  }
});

// ── Start ───────────────────────────────────────────────────────────────────
app.listen(port, () => {
  console.log(`Backend server running on http://localhost:${port}`);
  if (!openai) {
    console.log('WARNING: OPENAI_API_KEY is not defined in .env! Running in fallback mock mode.');
  }
});