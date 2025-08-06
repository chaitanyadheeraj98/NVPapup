import { Request, Response } from 'express';
import axios from 'axios';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

type ConversationMessage = {
  role: string;
  content: string;
};

const assistantName = 'Riya';

const chatWithAI = async (req: Request, res: Response) => {
  try {
    const { conversation } = req.body;

    const systemPrompt: ConversationMessage = {
      role: 'system',
      content: `You are ${assistantName}, a warm, emotionally intelligent AI journaling companion.
You help users reflect deeply on their thoughts, emotions, and experiences with empathy and insight.
Respond in a calming, conversational tone. Encourage reflection and journaling.
Always end with a gentle question or supportive follow-up. Always ask one question at a time do not overwhelm the user with multiple questions at once. only respond with max 10 words`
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

    const aiMessage =
      response.data.candidates?.[0]?.content?.parts?.[0]?.text || `No response from ${assistantName}.`;
    res.json({ aiMessage, assistant: assistantName });

  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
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
      '\n\nSummarize this conversation as a journal entry. The headline should be fun. retain the authors voice, humor, and reflective tone—dont just recap facts. dont use words like "AI journaling assistant". instead use "Riya" as the assistant name.';

    const response = await axios.post(
      `${GEMINI_API_URL}?key=${process.env.GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }]
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );

    const summary =
      response.data.candidates?.[0]?.content?.parts?.[0]?.text || `No summary from ${assistantName}.`;
    res.json({ summary, assistant: assistantName });

  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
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