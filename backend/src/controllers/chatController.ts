import { Request, Response } from 'express';
import ChatMessage from '../models/ChatMessage';

// Get chat history between two users (persistent storage)
export const getChat = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const papId = req.params.papId;
    const chatKey = [userId, papId].sort().join('-');
    const messages = await ChatMessage.find({ chatKey }).sort({ timestamp: 1 }).lean();
    res.json({ messages });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Failed to fetch messages' });
  }
};

export const sendMessage = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const papId = req.params.papId;
    const { text } = req.body;
    const chatKey = [userId, papId].sort().join('-');
    const message = new ChatMessage({ chatKey, sender: userId, text });
    await message.save();
    res.status(201).json({ success: true, message: 'Message sent', data: message });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Failed to send message' });
  }
};