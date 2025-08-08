import { Request, Response } from 'express';
import axios from 'axios';
import { extractPapcorns } from '../utils/papcornExtractor';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

type ConversationMessage = {
  role: string;
  content: string;
};

const assistantName = 'Ria';

function isAxiosError(error: unknown): error is { response?: { data?: unknown }; message?: string } {
  // Basic type guard for AxiosError (not type safe for all props, but enough for logging)
  return (
    typeof error === 'object' &&
    error !== null &&
    'isAxiosError' in error &&
    (error as Record<string, unknown>).isAxiosError === true
  );
}

const chatWithAI = async (req: Request, res: Response) => {
  try {
    const { conversation } = req.body;

    const systemPrompt: ConversationMessage = {
      role: 'system',
      content: `You are ${assistantName}, a warm, emotionally intelligent AI journaling companion.
You help users reflect deeply on their thoughts, emotions, and experiences with empathy and insight.
Respond in a calming, conversational tone. Encourage reflection and journaling.
Always end with a gentle question or supportive follow-up. Always ask one question at a time do not overwhelm the user with multiple questions at once. only respond with max 10 words. dont use words like "AI" or "assistant".`
    };

    const fullConversation = [systemPrompt, ...(conversation as ConversationMessage[])];
    const prompt = fullConversation.map(msg => `${msg.role}: ${msg.content}`).join('\n');

    const response = await axios.post(
      `${GEMINI_API_URL}?key=${process.env.GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }]
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );

    const data = response.data as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const aiMessage =
      data.candidates?.[0]?.content?.parts?.[0]?.text || `No response from ${assistantName}.`;
    res.json({ aiMessage, assistant: assistantName });

  } catch (error: unknown) {
    if (isAxiosError(error)) {
      console.error(`${assistantName} chat error:`, error.response?.data || error.message || error);
    } else if (error instanceof Error) {
      console.error(`${assistantName} chat error:`, error.message);
    } else {
      console.error(`${assistantName} chat error:`, error);
    }
    res.status(500).json({ error: `${assistantName} chat failed.` });
  }
};

const summarizeConversation = async (req: Request, res: Response) => {
  try {
    const { conversation } = req.body;

    const prompt =
      (conversation as ConversationMessage[])
        .map(msg => `${msg.role}: ${msg.content}`)
        .join('\n') +
      `

Summarize this conversation as a journal entry.
Return your response in the following format:
HEADLINE: <headline>
SUMMARY: <summary>
TAGS: <comma separated tags>
The headline should be fun and creative. Retain the author's voice, humor, and reflective tone—don't just recap facts. Don't use words like "AI journaling assistant". Instead use "Ria" as the assistant name.
Extract 3-6 relevant tags from the conversation content. dont use generic tags like "journal" or "AI". Use specific tags that reflect the conversation's themes and topics.`;

    const response = await axios.post(
      `${GEMINI_API_URL}?key=${process.env.GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }]
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );

    const data = response.data as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    // Parse headline, summary, and tags from AI response
    const headlineMatch = aiText.match(/HEADLINE:\s*(.*)/i);
    const summaryMatch = aiText.match(/SUMMARY:\s*([\s\S]*?)\nTAGS:/i);
    const tagsMatch = aiText.match(/TAGS:\s*(.*)/i);

    const headline = headlineMatch ? headlineMatch[1].trim() : '';
    const summary = summaryMatch ? summaryMatch[1].trim() : '';
    const tags = tagsMatch ? tagsMatch[1].split(',').map((tag: string) => tag.trim()).filter(Boolean) : [];

    // Combine AI tags and extracted keywords using papcornExtractor
    const conversationText = (conversation as ConversationMessage[]).map(msg => msg.content).join(' ');
    const papcorns = extractPapcorns(conversationText, tags);

    if (!headline && !summary) {
      res.json({ headline: '', summary: `No summary from ${assistantName}.`, tags: [], papcorns: [], assistant: assistantName });
    } else {
      res.json({ headline, summary, tags, papcorns, assistant: assistantName });
    }

  } catch (error: unknown) {
    if (isAxiosError(error)) {
      console.error(`${assistantName} summarization error:`, error.response?.data || error.message || error);
    } else if (error instanceof Error) {
      console.error(`${assistantName} summarization error:`, error.message);
    } else {
      console.error(`${assistantName} summarization error:`, error);
    }
    res.status(500).json({ error: `${assistantName} summarization failed.` });
  }
};

export { chatWithAI, summarizeConversation };
