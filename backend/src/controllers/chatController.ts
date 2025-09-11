import { Request, Response } from 'express';
import ChatMessage from '../models/ChatMessage';
import { io } from '../server'; // server exports io
import logger from '../utils/logger';

// Define interface for user object
interface UserRequest {
  _id?: string | { toString(): string };
  id?: string;
}

// Helper to get stable user id from req.user
function getUserIdFromReq(req: Request): string | null {
  const u = req.user as UserRequest;
  if (!u) return null;
  // Mongoose documents usually expose _id and an id getter
  if (u._id) {
    return typeof u._id === 'string' ? u._id : u._id.toString();
  }
  return u.id ?? null;
}

// Get chat history between two users (persistent storage)
export const getChat = async (req: Request, res: Response) => {
  try {
    const userId = getUserIdFromReq(req);
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const papId = req.params.papId;
    const chatKey = [userId, papId].sort().join('-');
    const messages = await ChatMessage.find({ chatKey }).sort({ timestamp: 1 }).lean();
    res.json({ messages });
  } catch (error) {
    logger.error('getChat error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch messages' });
  }
};

export const sendMessage = async (req: Request, res: Response) => {
  try {
    // Extract user ID from authenticated request
    const userId = getUserIdFromReq(req);
    if (!userId) {
      logger.error('sendMessage: No user ID found in request');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const papId = req.params.papId;
    const { text } = req.body;
    
    // Validate message text
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }

    // Create standardized chat room key (matches socket.io room format)
    const chatKey = [userId, papId].sort().join('-');
    
    // Create and save the message
    try {
  // Log the attempt for debugging
  logger.info(`Attempting to save message from ${userId} to chat ${chatKey}`);
      
      const message = new ChatMessage({ 
        chatKey, 
        sender: userId, 
        text: text.trim(),
        timestamp: new Date() 
      });
      
  const saved = await message.save();
  logger.info(`Message saved successfully: ${saved._id}`);

      // Emit to connected sockets in the chat room
      try {
  logger.info(`Broadcasting message ${saved._id} to room ${chatKey}`);
        io.to(chatKey).emit('newMessage', saved);
      } catch (emitErr) {
        // Non-critical error, just log it
  logger.warn('Failed to emit message to sockets:', emitErr);
      }

      // Always return the saved message to the REST client
      return res.status(201).json({ 
        success: true, 
        message: 'Message sent', 
        data: saved 
      });
    } catch (saveErr) {
      logger.error('Failed to save message:',
        saveErr instanceof Error ? saveErr.stack || saveErr.message : saveErr);
      return res.status(500).json({ 
        success: false, 
        message: 'Database error: Failed to save message' 
      });
    }
  } catch (error) {
    logger.error('sendMessage error:',
      error instanceof Error ? error.stack || error.message : error);
    return res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
};