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

    // Get user from database
    const user = await User.findById(decoded.userId).select('-password');
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'User not found'
      });
      return;
    }

    // Attach user to request
    req.user = user;

    // Optionally update lastActive/isOnline only on certain actions (e.g., POST, PUT, PATCH)
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      user.lastActive = new Date();
      user.isOnline = true;
      await user.save();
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
      const user = await User.findById(decoded.userId).select('-password');
      if (user) {
        req.user = user;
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

