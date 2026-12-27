import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    cycle: { type: Number, required: true, min: 1 },
    userId: { type: String, required: true },
    userName: { type: String, required: true, maxlength: 80 },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

chatSchema.index({ matchId: 1, cycle: 1, createdAt: -1 });

export const Chat = mongoose.models.Chat ?? mongoose.model('Chat', chatSchema);
