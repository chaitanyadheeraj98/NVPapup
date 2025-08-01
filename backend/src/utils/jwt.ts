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
  userId: string;
  email: string;
}

export const generateToken = (user: IUser): string => {
  const payload: JWTPayload = {
    userId: user._id,
    email: user.email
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
    const decoded = jwt.verify(token, secret, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    }) as JWTPayload;
    return decoded;
  } catch (error) {
    // Use winston for logging in production, console.error otherwise
    if (process.env.NODE_ENV === 'production') {
      logger.error('JWT verification failed');
    } else {
      console.error('JWT verification failed:', error);
    }
    throw new Error('Invalid or expired token');
  }
};

// Example for token revocation (pseudo-code, not implemented):
// export const isTokenRevoked = async (token: string): Promise<boolean> => {
//   // Check a blacklist in your DB or cache (e.g., Redis)
//   // return await redisClient.exists(`revoked:${token}`);
//   return false;
// }