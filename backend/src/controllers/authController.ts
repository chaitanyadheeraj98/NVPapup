import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import User, { IUser } from '../models/User';
import { generateToken } from '../utils/jwt';
import validator from 'validator';
import { MIN_AGE, MAX_AGE } from '../constants/ageLimits';
import logger from '../utils/logger';

// Helper function to sanitize email input for NoSQL injection prevention
function sanitizeEmail(email: string): string {
  // Only allow valid email characters, remove anything else
  return typeof email === 'string'
    ? email.replace(/[^\w@.\-+]/g, '').toLowerCase().trim()
    : '';
}

// Register new user
export const register = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { name, email, password, gender, age }: Partial<IUser> = req.body;

    // Input validation
    if (
      !name ||
      !email ||
      !password ||
      !gender ||
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof gender !== 'string' ||
      typeof age !== 'number'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, password, gender, and age are required'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }

    if (!['male', 'female'].includes(gender)) {
      return res.status(400).json({
        success: false,
        message: 'Gender must be either "male" or "female"'
      });
    }

    if (age < MIN_AGE || age > MAX_AGE) {
      return res.status(400).json({
        success: false,
        message: `Age must be between ${MIN_AGE} and ${MAX_AGE}`
      });
    }

    // Sanitize email to prevent NoSQL injection
    const safeEmail = sanitizeEmail(email);

    // Use validator.js for robust email validation
    if (!validator.isEmail(safeEmail)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    // Check for existing user
    const existingUser = await User.findOne({ email: safeEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    // Create new user (password will be hashed in pre-save hook)
    const user = new User({
      name: name.trim(),
      email: safeEmail,
      password,
      gender,
      age,
      joinDate: new Date(),
      preferences: {
        theme: 'auto',
        notifications: true,
        privacy: 'private'
      },
      isOnline: true,
      lastActive: new Date(),
      journalCount: 0
    });

    await user.save();

    // Generate JWT token
    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
          joinDate: user.joinDate,
          gender: user.gender,
          age: user.age
        },
        token
      }
    });

  } catch (error) {
  logger.error('🛑 Registration error', error);
    res.status(500).json({
      success: false,
      message: 'Server error during registration'
    });
  }
};

// Login user  
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (
      !email ||
      !password ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
      return;
    }

    // Sanitize email to prevent NoSQL injection
    const safeEmail = sanitizeEmail(email);

    // Use validator.js for robust email validation
    if (!validator.isEmail(safeEmail)) {
      res.status(400).json({ success: false, message: 'Invalid email format' });
      return;
    }

    // Find user and include password field
    const user = await User.findOne({ email: safeEmail }).select('+password');
    
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
      return;
    }

    // Verify password
    const isMatch = await bcrypt.compare(password, user.password);
    
    if (!isMatch) {
      res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
      return;
    }

    // Generate token
    const token = generateToken(user);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          avatar: user.avatar
        },
        token
      }
    });

  } catch (error) {
  logger.error('💥 Login error', error);
    res.status(500).json({
      success: false,
      message: 'Server error during login'
    });
  }
};

// Get current user profile
export const getProfile = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const user = await User.findById(req.user?.id).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      user
    });

  } catch (error) {
  logger.error('Profile error', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// Update user profile
export const updateProfile = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { bio, interests, preferences } = req.body;
    const userId = req.user?.id;

    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        ...(bio && { bio }),
        ...(interests && { interests }),
        ...(preferences && { preferences }),
        lastActive: new Date()
      },
      { new: true, runValidators: true }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: updatedUser
    });

  } catch (error) {
  logger.error('Profile update error', error);
    res.status(500).json({
      success: false,
      message: 'Server error during profile update'
    });
  }
};

// Logout user
export const logout = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?.id;

    // Update user's online status
    await User.findByIdAndUpdate(userId, {
      isOnline: false,
      lastActive: new Date()
    });

    res.json({
      success: true,
      message: 'Logged out successfully'
    });

  } catch (error) {
  logger.error('Logout error', error);
    res.status(500).json({
      success: false,
      message: 'Server error during logout'
    });
  }
};