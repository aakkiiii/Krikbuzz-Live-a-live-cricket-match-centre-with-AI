import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    cycle: { type: Number, required: true, min: 1 },
    innings: { type: Number, required: true, min: 1 },
    over: { type: Number, required: true, min: 0 },
    userId: { type: String, required: true },
    bucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
    status: { type: String, enum: ['pending', 'correct', 'adjacent', 'wrong'], default: 'pending' },
    points: { type: Number, min: 0, default: 0 },
    actualRuns: { type: Number, min: 0, default: null },
    settledAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

predictionSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1, userId: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, cycle: 1, userId: 1, points: -1 });

export const Prediction = mongoose.models.Prediction ?? mongoose.model('Prediction', predictionSchema);
