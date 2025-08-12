import axios from 'axios';

export type GeminiScore = {
  score: number;          // 0..10
  reasons: string[];      // brief bullet points
  flags?: string[];       // e.g., ['too_short','spammy','nsfw']
};

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

const SCHEMA_HINT = `
Return ONLY compact JSON:

{
  "score": <0..10 integer>,
  "reasons": ["brief", "objective", "bullets"],
  "flags": ["optional", "strings"]
}

Scoring rubric (add, don't average):
- Clarity & coherence (0..2)
- Reflection/insight (0..3)
- Specifics & examples (0..2)
- Actionability / next steps (0..2)
- Emotional awareness (0..1)
Penalties:
- Too short (<60 words): cap at 2 and add "too_short"
- Repetitive/empty/filler: subtract up to 2 and add "spammy"
Clamp final to 0..10.
`;

export async function scoreJournalWithGemini(content: string): Promise<GeminiScore> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY missing');

  const prompt = [
    `You are a strict journaling quality scorer.`,
    SCHEMA_HINT,
    `Journal entry:\n"""${content}"""`,
  ].join('\n\n');

  type GeminiApiResponse = {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          inlineData?: { data?: string };
        }>;
      };
    }>;
  };

  const { data } = await axios.post<GeminiApiResponse>(
    `${GEMINI_API_URL}?key=${apiKey}`,
    {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 256,
        responseMimeType: 'application/json',
      },
    },
    { timeout: 15_000 }
  );

  // Gemini REST shape
  const text =
    data?.candidates?.[0]?.content?.parts?.[0]?.text ??
    data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  // Parse JSON robustly
  let parsed: GeminiScore | null = null;
  try {
    if (typeof text === 'string') {
      parsed = JSON.parse(text);
    }
  } catch {
    const m = String(text).match(/\{[\s\S]*\}/);
    if (m) parsed = JSON.parse(m[0]);
  }
  if (!parsed || typeof parsed.score !== 'number') {
    throw new Error('Gemini returned unexpected format');
  }

  // Normalize
  return {
    score: Math.max(0, Math.min(10, Math.round(parsed.score))),
    reasons: Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 6) : [],
    flags: Array.isArray(parsed.flags) ? parsed.flags : [],
  };
}