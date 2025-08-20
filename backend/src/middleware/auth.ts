import { Request, Response, NextFunction } from 'express';
import { verifyToken, JWTPayload } from '../utils/jwt';
import User, { IUser } from '../models/User';

// Extend Express Request type to include user
declare module 'express-serve-static-core' {
  interface Request {
    user?: IUser;
  }
}

// Helper to extract token from Authorization header
function extractToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  // Accepts "Bearer TOKEN" or just "TOKEN"
  const parts = authHeader.split(' ');
  if (parts.length === 2 && /^Bearer$/i.test(parts[0])) {
    return parts[1];
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return null;
}

// Strict authentication middleware
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractToken(req.headers.authorization);

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Access token is required'
      });
      return;
    }

    // Verify the token
    const decoded: JWTPayload = verifyToken(token);

    // Define possible token structure types
    type TokenPayload = JWTPayload & {
      userId?: string | number;
      id?: string | number;
      _id?: string | number;
      sub?: string | number;
    };
    
    // Accept multiple possible id fields from JWT payload
    const decodedToken = decoded as TokenPayload;
    const foundUserId =
      decodedToken.userId ||
      decodedToken.id ||
      decodedToken._id ||
      decodedToken.sub ||
      null;

    if (!foundUserId) {
      res.status(401).json({
        success: false,
        message: 'Token payload missing user identifier'
      });
      return;
    }

    // Get user from database
    try {
      const foundUser = await User.findById(String(foundUserId)).select('-password');
      if (!foundUser) {
        // In development mode, allow requests with valid tokens even if user not in DB
        if (process.env.NODE_ENV !== 'production') {
          console.warn(`[AUTH] DEV MODE: User ${foundUserId} not found in DB but has valid token. Creating virtual user.`);
          
          // Create a virtual user object with minimal required fields
          req.user = {
            _id: String(foundUserId),
            email: decodedToken.email || 'dev@example.com',
            name: decodedToken.username || `dev_${typeof foundUserId === 'string' ? foundUserId.slice(0, 6) : String(foundUserId).slice(0, 6)}`,
            isVirtual: true, // Mark as virtual
            // Required fields with default values
            password: '',
            joinDate: new Date(),
            preferences: {
              theme: 'light' as const,
              notifications: true,
              privacy: 'private' as const
            },
            interests: [],
            isOnline: true,
            lastActive: new Date(),
            journalCount: 0,
            journalCredits: 0,
            creditsToMatch: 100,
            comparePassword: async () => false,
            gender: 'male' as const,
            age: 30
          } as unknown as IUser;
          
          next();
          return;
        }
        
        res.status(401).json({
          success: false,
          message: 'User not found'
        });
        return;
      }
      
      // Normal flow - user found
      req.user = foundUser;
    } catch (dbError) {
      console.error('[AUTH] Database error finding user:', dbError);
      
      // In development, create virtual user
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[AUTH] DEV MODE: Database error, creating virtual user');
        // Create a virtual user object with minimal required fields
        req.user = {
          _id: String(foundUserId),
          email: decodedToken.email || 'dev@example.com',
          name: decodedToken.username || `dev_${typeof foundUserId === 'string' ? foundUserId.slice(0, 6) : String(foundUserId).slice(0, 6)}`,
          isVirtual: true, // Mark as virtual
          // Required fields with default values
          password: '',
          joinDate: new Date(),
          preferences: {
            theme: 'light' as const,
            notifications: true,
            privacy: 'private' as const
          },
          interests: [],
          isOnline: true,
          lastActive: new Date(),
          journalCount: 0,
          journalCredits: 0,
          creditsToMatch: 100,
          comparePassword: async () => false,
          gender: 'male' as const,
          age: 30
        } as unknown as IUser;
        
        next();
        return;
      }
      
      res.status(500).json({
        success: false,
        message: 'Database error during authentication'
      });
      return;
    }

    try {
      // Update lastActive using atomic update to avoid validation issues
      if (req.user) {
        await User.updateOne({ _id: req.user._id }, { $set: { lastActive: new Date(), isOnline: true } });
      }
    } catch (updateErr) {
      console.warn('Non-critical error updating user lastActive:', updateErr);
      // Don't fail auth just because the lastActive update failed
    }

    next();
  } catch (error) {
    console.error('Authentication error:', error);

    if (error instanceof Error) {
      if (error.name === 'JsonWebTokenError') {
        res.status(403).json({
          success: false,
          message: 'Invalid token format'
        });
        return;
      } else if (error.name === 'TokenExpiredError') {
        res.status(403).json({
          success: false,
          message: 'Token has expired'
        });
        return;
      }
    }

    res.status(500).json({
      success: false,
      message: 'Authentication failed'
    });
  }
};

// Optional authentication middleware
export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractToken(req.headers.authorization);

    if (token) {
      const decoded: JWTPayload = verifyToken(token);
      // Accept multiple possible id fields from JWT payload
      type TokenPayload = JWTPayload & {
        userId?: string | number;
        id?: string | number;
        _id?: string | number;
        sub?: string | number;
      };
      const decodedToken = decoded as TokenPayload;
      const userId = 
        decodedToken.userId || 
        decodedToken.id || 
        decodedToken._id || 
        decodedToken.sub;

      if (userId) {
        const foundUser = await User.findById(String(userId)).select('-password');
        if (foundUser) {
          req.user = foundUser;
        }
      }
    }
    next();
  } catch (error) {
    console.error('Optional auth error:', error);
    // Continue without authentication
    next();
  }
};

export const auth = (req: Request, res: Response, next: NextFunction): void => {
  // authentication logic here
  next();
};

// To enable CORS, configure it in your main server file (e.g., app.ts or index.ts):
// import cors from 'cors';
// app.use(cors({ origin: 'http://localhost:5173', credentials: true }));

