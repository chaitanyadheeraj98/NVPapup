import { Router } from 'express';
import mongoose from 'mongoose';
import { recomputeScorecard } from '../controllers/scoreCardController';
import { authenticateToken } from '../middleware/auth';
import ChatMessage from '../models/ChatMessage';
import { io } from '../server';

const router = Router();

// Ensure these routes are behind authentication and admin checks
router.post('/scorecard/recompute', authenticateToken, recomputeScorecard);

// Add diagnostic routes for development mode only
if (process.env.NODE_ENV !== 'production') {
    // Get active socket connections
    router.get('/socket-status', authenticateToken, (req, res) => {
        try {
            const sockets = Array.from(io.sockets.sockets.entries());
            
            const socketInfo = sockets.map(([id, socket]) => ({
                id,
                connected: socket.connected,
                handshake: {
                    address: socket.handshake.address,
                    time: socket.handshake.time,
                    secure: socket.handshake.secure,
                    issued: socket.handshake.issued,
                    url: socket.handshake.url,
                    xdomain: socket.handshake.xdomain,
                },
                rooms: Array.from(socket.rooms),
                data: {
                    userId: socket.data?.userId,
                    isAnonymous: socket.data?.isAnonymous,
                    isUnverified: socket.data?.isUnverified
                }
            }));
            
            res.json({
                totalConnections: io.engine.clientsCount,
                activeSockets: socketInfo,
                rooms: Object.fromEntries(
                    Object.entries(io.sockets.adapter.rooms)
                        .map(([key, value]) => [key, Array.from(value)])
                )
            });
        } catch (err) {
            res.status(500).json({
                error: 'Failed to get socket status',
                details: err instanceof Error ? err.message : String(err)
            });
        }
    });

    // Send a test message to a specific chat
    router.post('/send-test-message', authenticateToken, async (req, res) => {
        try {
            const { chatKey, message } = req.body;
            
            if (!chatKey || !message) {
                return res.status(400).json({ error: 'chatKey and message are required' });
            }
            
            // Create a test message
            const chatMessage = new ChatMessage({
                chatKey,
                sender: req.user?._id || 'system',
                text: message,
                timestamp: new Date()
            });
            
            // Save to database
            const saved = await chatMessage.save();
            
            // Emit via socket.io
            io.to(chatKey).emit('newMessage', saved);
            
            res.json({ 
                success: true, 
                message: 'Test message sent', 
                data: saved,
                emitted: true,
                rooms: Array.from(io.sockets.adapter.rooms.keys())
            });
        } catch (err) {
            res.status(500).json({
                error: 'Failed to send test message',
                details: err instanceof Error ? err.message : String(err)
            });
        }
    });

    // Check database connection
    router.get('/db-status', authenticateToken, async (req, res) => {
        try {
            // Check if connection is established and db is available
            if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
                return res.status(500).json({
                    error: 'Database not connected',
                    readyState: mongoose.connection.readyState
                });
            }
            
            // Perform ping operation to check database connection
            await mongoose.connection.db.admin().ping();
            
            // Get database stats
            const stats = await mongoose.connection.db.stats();
            
            // Count of chat messages
            const messageCount = await ChatMessage.countDocuments();
            
            res.json({
                connected: mongoose.connection.readyState === 1,
                readyState: mongoose.connection.readyState,
                stats: {
                    db: mongoose.connection.name,
                    collections: stats.collections,
                    documents: stats.objects,
                    dataSize: stats.dataSize,
                    storageSize: stats.storageSize,
                    indexes: stats.indexes
                },
                models: {
                    chatMessages: messageCount
                }
            });
        } catch (err) {
            res.status(500).json({
                error: 'Database connection issue',
                details: err instanceof Error ? err.message : String(err),
                readyState: mongoose.connection.readyState
            });
        }
    });

    // Clear all messages for a specific chat (for testing)
    router.delete('/clear-chat/:chatKey', authenticateToken, async (req, res) => {
        try {
            const { chatKey } = req.params;
            
            const result = await ChatMessage.deleteMany({ chatKey });
            
            res.json({
                success: true,
                message: `Deleted ${result.deletedCount} messages from chat ${chatKey}`,
                deletedCount: result.deletedCount
            });
        } catch (err) {
            res.status(500).json({
                error: 'Failed to clear chat messages',
                details: err instanceof Error ? err.message : String(err)
            });
        }
    });
}

export default router;