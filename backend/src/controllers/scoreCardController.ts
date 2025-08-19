/**
 * Scorecard Pipeline - README
 * 
 * Integration Flow:
 * 1. User writes journal content in chat interface
 * 2. Frontend calls /api/ai/summarize to get AI summary
 * 3. User saves journal via POST to /api/journal
 * 4. Backend automatically calls deriveFromJournalAndUpsert in the same request
 * 5. Scorecard is updated based on journal content signals
 * 
 * The scorecard update is completely transparent to the user - there is no UI
 * component that displays or interacts with the scorecard data. This is an
 * internal-only feature for future recommendation improvements.
 */

import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Journal from '../models/Journal';
import UserScorecard from '../models/UserScorecard';
import { 
  extractSignals, 
  applyDeltas,
  createDefaultScorecard
} from '../services/scoreEngine';

/**
 * Derive scorecard signals from journal content and upsert to database
 * This is the main function called after journal creation
 */
export async function deriveFromJournalAndUpsert(
  reqUserId: string, 
  journalId: string
): Promise<void> {
  try {
    // Validate parameters
    if (!reqUserId || !journalId) {
      console.error('Invalid parameters for scorecard update', { reqUserId: !!reqUserId, journalId: !!journalId });
      return;
    }

    // Ensure valid MongoDB ObjectIds
    if (!mongoose.Types.ObjectId.isValid(reqUserId) || !mongoose.Types.ObjectId.isValid(journalId)) {
      console.error('Invalid ObjectIds for scorecard update', { 
        validUserId: mongoose.Types.ObjectId.isValid(reqUserId),
        validJournalId: mongoose.Types.ObjectId.isValid(journalId)
      });
      return;
    }

    // Load the journal
    const journal = await Journal.findById(journalId);
    
    if (!journal) {
      console.error('Journal not found for scorecard update', { journalId });
      return;
    }

    // Security check: ensure the journal belongs to the requesting user
    if (!journal.userId.equals(reqUserId)) {
      console.error('User ID mismatch in scorecard update', { 
        journalUserId: journal.userId.toString(), 
        requestUserId: reqUserId 
      });
      return;
    }

    // Extract signals from journal content
    const journalText = journal.content;
    console.log(`Extracting signals from journal (ID: ${journalId}, length: ${journalText.length})`);
    const signals = extractSignals(journalText);

    // Find existing scorecard or create a new one
    let userScorecard = await UserScorecard.findOne({ user_id: reqUserId });
    
    if (!userScorecard) {
      console.log(`Creating new scorecard for user ${reqUserId}`);
      userScorecard = new UserScorecard({
        user_id: reqUserId,
        scorecard: createDefaultScorecard(),
        provenance: {
          entry_count: 0,
          last_updated_at: new Date(),
          model_version: 'rule-v1'
        }
      });
    }

    // Get the last update time for decay calculation
    const lastUpdated = userScorecard.provenance.last_updated_at;
    
    // Apply signals to the scorecard
    console.log(`Updating scorecard for user ${reqUserId} with signals`);
    const updatedScorecard = applyDeltas(
      userScorecard.scorecard,
      signals,
      lastUpdated
    );

    // Update the scorecard
    userScorecard.scorecard = updatedScorecard;
    userScorecard.provenance.entry_count += 1;
    userScorecard.provenance.last_updated_at = new Date();

    // Save the updated scorecard
    await userScorecard.save();
    
    console.log(`Scorecard successfully updated for user ${reqUserId} (entry #${userScorecard.provenance.entry_count})`);

  } catch (error) {
    console.error('Error updating scorecard:', error);
    // Don't throw - this is fire-and-forget
  }
}

/**
 * Admin-only endpoint to manually recompute a scorecard
 * This is for testing/development only
 */
export const recomputeScorecard = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    // Check if user is authenticated
    const adminId = req.user?._id || req.user?.id;
    if (!adminId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Check if user is admin (implement your admin check here)
    const isAdmin = await isAdminUser(adminId.toString());
    if (!isAdmin) {
      return res.status(403).json({ success: false, message: 'Forbidden: Admin access required' });
    }

    // Get user ID and journal ID from request
    const { userId, journalId } = req.body;
    
    if (!userId || !journalId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Both userId and journalId are required' 
      });
    }

    // Call the same function used in the normal flow
    await deriveFromJournalAndUpsert(userId, journalId);

    return res.json({ 
      success: true, 
      message: 'Scorecard recomputation triggered' 
    });

  } catch (error) {
    console.error('Error in recompute scorecard endpoint:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Server error during scorecard recomputation' 
    });
  }
};

/**
 * Helper function to check if a user has admin privileges
 * Replace with your actual admin check logic
 */
async function isAdminUser(userId: string): Promise<boolean> {
  // This is a placeholder - implement your actual admin check here
  // Example: check a role field in user document, or an admin list
  try {
    // Example implementation (replace with your own logic)
    const adminUsers = process.env.ADMIN_USERS?.split(',') || [];
    return adminUsers.includes(userId);
  } catch (error) {
    console.error('Admin check error:', error);
    return false;
  }
}