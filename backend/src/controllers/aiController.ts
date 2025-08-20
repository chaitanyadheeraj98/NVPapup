import { Request, Response } from 'express';
import axios, { AxiosError } from 'axios';
import { extractPapcorns } from '../utils/papcornExtractor';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const ASSISTANT_NAME = 'Ria';

type ConversationMessage = {
  role: string;
  content: string;
};

function isAxiosLike(error: unknown): error is AxiosError {
  return axios.isAxiosError(error);
}

async function safePostToProvider(
  url: string,
  body: unknown,
  headers: Record<string, string> = {}
) {
  const MAX_ATTEMPTS = 3;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const resp = await axios.post(url, body, { headers, timeout: 30_000 });
      return resp;
    } catch (err: unknown) {
      const axiosErr = isAxiosLike(err) ? err : undefined;
      const status = axiosErr?.response?.status;
      const isTransient = status === 429 || status === 503 || status === 504 || !status;
      // If last attempt or non-transient error -> rethrow
      if (attempt === MAX_ATTEMPTS || !isTransient) {
        throw err;
      }
      // backoff ms
      const backoff = 300 * Math.pow(2, attempt - 1);
      await new Promise(r => setTimeout(r, backoff));
    }
  }
  // should never reach here
  throw new Error('safePostToProvider failed unexpectedly');
}

const chatWithAI = async (req: Request, res: Response) => {
  try {
    const { conversation } = req.body as { conversation: ConversationMessage[] };
    const systemPrompt: ConversationMessage = {
      role: 'system',
      content: `You are ${ASSISTANT_NAME}, a warm, emotionally intelligent AI journaling companion.
You help users reflect deeply on their thoughts, emotions, and experiences with empathy and insight.
Respond in a calming, conversational tone. Encourage reflection and journaling.
Always end with a gentle question or supportive follow-up. Always ask one question at a time. Only respond with max 10 words. Don't use words like "AI" or "assistant".`
    };

    const fullConversation = [systemPrompt, ...(conversation || [])];
    const prompt = fullConversation.map(msg => `${msg.role}: ${msg.content}`).join('\n');

    const payload = {
      contents: [{ parts: [{ text: prompt }] }]
    };

    const url = `${GEMINI_API_URL}?key=${process.env.GEMINI_API_KEY}`;
    const headers = { 'Content-Type': 'application/json' };

    const providerResp = await safePostToProvider(url, payload, headers);
    const data = providerResp.data as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const aiMessage = data.candidates?.[0]?.content?.parts?.[0]?.text || `No response from ${ASSISTANT_NAME}.`;
    return res.json({ aiMessage, assistant: ASSISTANT_NAME });
  } catch (error: unknown) {
    // Log helpful diagnostics but avoid leaking provider secrets
    if (isAxiosLike(error)) {
      const snippet =
        typeof error.response?.data === 'string'
          ? error.response!.data.slice(0, 1000)
          : JSON.stringify(error.response?.data || {}).slice(0, 1000);
      console.error(`${ASSISTANT_NAME} chat error:`, {
        message: error.message,
        status: error.response?.status,
        bodySnippet: snippet
      });
      // Map provider errors to 502 (Bad Gateway)
      const statusCode = error.response?.status ? 502 : 500;
      return res
        .status(statusCode)
        .json({ error: `${ASSISTANT_NAME} chat failed: provider unavailable.` });
    } else if (error instanceof Error) {
      console.error(`${ASSISTANT_NAME} chat error:`, error.message);
      return res.status(500).json({ error: `${ASSISTANT_NAME} chat failed.` });
    } else {
      console.error(`${ASSISTANT_NAME} chat error:`, error);
      return res.status(500).json({ error: `${ASSISTANT_NAME} chat failed.` });
    }
  }
};

const summarizeConversation = async (req: Request, res: Response) => {
  try {
    const { conversation } = req.body as { conversation: ConversationMessage[] };

    const prompt =
      (conversation || []).map(msg => `${msg.role}: ${msg.content}`).join('\n') +
      `

Summarize this conversation as a journal entry.
Return your response in the following format:
HEADLINE: <headline>
SUMMARY: <summary>
TAGS: <comma separated tags>
The headline should be fun and creative. Retain the author's voice, humor, and reflective tone—don't just recap facts. Use "Ria" as the assistant name.
Extract 3-6 relevant tags from the conversation content. Don't use generic tags like "journal" or "AI". Use specific tags that reflect the conversation's themes and topics.`;

    const payload = {
      contents: [{ parts: [{ text: prompt }] }]
    };

    const url = `${GEMINI_API_URL}?key=${process.env.GEMINI_API_KEY}`;
    const headers = { 'Content-Type': 'application/json' };

    const providerResp = await safePostToProvider(url, payload, headers);
    const data = providerResp.data as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

    const headlineMatch = aiText.match(/HEADLINE:\s*(.*)/i);
    const summaryMatch = aiText.match(/SUMMARY:\s*([\s\S]*?)\nTAGS:/i);
    const tagsMatch = aiText.match(/TAGS:\s*(.*)/i);

    const headline = headlineMatch ? headlineMatch[1].trim() : '';
    const summary = summaryMatch ? summaryMatch[1].trim() : '';
    const tags = tagsMatch ? tagsMatch[1].split(',').map(t => t.trim()).filter(Boolean) : [];

    // Combine AI tags and extracted keywords using papcornExtractor
    const conversationText = (conversation || []).map(msg => msg.content).join(' ');
    const papcorns = extractPapcorns(conversationText, tags);

    if (!headline && !summary) {
      return res.json({
        headline: '',
        summary: `No summary from ${ASSISTANT_NAME}.`,
        tags: [],
        papcorns: [],
        assistant: ASSISTANT_NAME
      });
    }

    return res.json({ headline, summary, tags, papcorns, assistant: ASSISTANT_NAME });
  } catch (error: unknown) {
    if (isAxiosLike(error)) {
      const snippet =
        typeof error.response?.data === 'string'
          ? error.response!.data.slice(0, 1000)
          : JSON.stringify(error.response?.data || {}).slice(0, 1000);
      console.error(`${ASSISTANT_NAME} summarization error:`, {
        message: error.message,
        status: error.response?.status,
        bodySnippet: snippet
      });
      return res
        .status(error.response?.status ? 502 : 500)
        .json({ error: `${ASSISTANT_NAME} summarization failed: provider unavailable.` });
    } else if (error instanceof Error) {
      console.error(`${ASSISTANT_NAME} summarization error:`, error.message);
      return res.status(500).json({ error: `${ASSISTANT_NAME} summarization failed.` });
    } else {
      console.error(`${ASSISTANT_NAME} summarization error:`, error);
      return res.status(500).json({ error: `${ASSISTANT_NAME} summarization failed.` });
    }
  }
};

export { chatWithAI, summarizeConversation };
