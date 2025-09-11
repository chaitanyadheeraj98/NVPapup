import mongoose from 'mongoose';
import dotenv from 'dotenv';
import logger from '../utils/logger';

dotenv.config();

const connectDatabase = async (): Promise<void> => {
  try {
    const mongoUri = process.env.MONGODB_URI;
    
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in environment variables');
    }

  logger.info('🔗 Attempting to connect to MongoDB...');
    
    // Add connection timeout and better options
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000, // Increased timeout
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 5,
      bufferCommands: false,
      retryWrites: true,
      retryReads: true,
      // Add these for better performance:
      maxIdleTimeMS: 30000,
      connectTimeoutMS: 10000
    });
    
  logger.info(`✅ MongoDB Connected: ${conn.connection.host}`);
  logger.info(`📊 Database: ${conn.connection.name}`);
    
    // Handle connection events
    mongoose.connection.on('error', err => {
  logger.error('❌ MongoDB connection error:', err);
    });
    
    mongoose.connection.on('disconnected', () => {
  logger.info('📡 MongoDB disconnected');
    });
    
    // Add reconnection handler
    mongoose.connection.on('reconnected', () => {
  logger.info('🔄 MongoDB reconnected');
    });
    
  } catch (error) {
  logger.error('❌ Error connecting to MongoDB:', error);
  logger.info('🔧 Please check:');
  logger.info('   - Your internet connection');
  logger.info('   - MongoDB Atlas cluster is running');
  logger.info('   - Connection string is correct');
  logger.info('   - Network access is configured in Atlas');
  logger.info('   - Database user has proper permissions');
    process.exit(1);
  }
};

export default connectDatabase;