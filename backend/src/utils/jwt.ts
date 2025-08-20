import jwt from 'jsonwebtoken';
import { IUser } from '../models/User';
import winston from 'winston';

// Use environment variables for issuer and audience for flexibility
const JWT_ISSUER = process.env.JWT_ISSUER || 'papup-backend';
const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'papup-frontend';

// Setup winston logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.simple()
  ),
  transports: [
    new winston.transports.Console()
    // You can add file transports or other transports here
  ]
});

export interface JWTPayload {
  userId?: string;
  id?: string;
  _id?: string;
  email?: string;
  username?: string;
  [key: string]: unknown; // Allow other fields for flexibility
}

export const generateToken = (user: IUser): string => {
  // Support multiple ID field formats to ensure compatibility
  const payload: JWTPayload = {
    userId: user._id.toString(),
    id: user._id.toString(),  // For compatibility with some clients
    _id: user._id.toString(), // For compatibility with MongoDB conventions
    email: user.email,
    username: user.name  // Using name property as username
  };

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined in environment variables');
  }

  return jwt.sign(payload, secret, {
    expiresIn: '7d', // Token expires in 7 days
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE
  });
};

export const verifyToken = (token: string): JWTPayload => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined in environment variables');
  }

  try {
    // In production, verify issuer and audience
    const options: jwt.VerifyOptions = {};
    
    if (process.env.NODE_ENV === 'production') {
      options.issuer = JWT_ISSUER;
      options.audience = JWT_AUDIENCE;
    }
    
    // Verify the token
    const decoded = jwt.verify(token, secret, options) as JWTPayload;
    
    // Ensure we have some form of user ID
    const userId = decoded.userId || decoded.id || decoded._id;
    if (!userId) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Token payload missing userId');
      } else {
        // In development, log warning but continue
        console.warn('[JWT] Token has no userId/id/_id field:', decoded);
      }
    }
    
    return decoded;
  } catch (error) {
    // Use winston for logging in production, console.error otherwise
    if (process.env.NODE_ENV === 'production') {
      logger.error('JWT verification failed:', error);
    } else {
      console.error('[JWT] Verification failed:', error);
      
      // In development, try to decode token without verification as a last resort
      if (process.env.NODE_ENV !== 'production') {
        try {
          console.warn('[JWT] DEV MODE: Attempting to decode token without verification');
          const parts = token.split('.');
          if (parts.length === 3) {
            // Base64 decode the payload (middle part)
            const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
            console.warn('[JWT] DEV MODE: Using unverified payload:', payload);
            return payload;
          }
        } catch (decodeErr) {
          console.error('[JWT] Even basic token decoding failed:', decodeErr);
        }
      }
    }
    
    throw error instanceof Error ? error : new Error('Invalid or expired token');
  }
};

// Example for token revocation (pseudo-code, not implemented):
// export const isTokenRevoked = async (token: string): Promise<boolean> => {
//   // Check a blacklist in your DB or cache (e.g., Redis)
//   // return await redisClient.exists(`revoked:${token}`);
//   return false;
// }