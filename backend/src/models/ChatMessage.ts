import mongoose, { Schema, Document } from 'mongoose';

export interface IChatMessage extends Document {
  chatKey: string;
  sender: string;
  text: string;
  timestamp: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>({
  chatKey: { type: String, required: true, index: true },
  sender: { type: String, required: true },
  text: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

export default mongoose.model<IChatMessage>('ChatMessage', ChatMessageSchema);