import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true, min: 1 },
    cycle: { type: Number, required: true, min: 1, default: 1 },
    innings: { type: Number, required: true, min: 1 },
    over: { type: Number, required: true, min: 0 },
    delivery: { type: Number, required: true, min: 1 },
    batter: { type: String, required: true },
    bowler: { type: String, required: true },
    runs: { type: Number, required: true, min: 0, max: 6 },
    extraRuns: { type: Number, default: 0, min: 0, max: 7 },
    extraType: { type: String, enum: ['none', 'wide', 'no-ball', 'bye', 'leg-bye'], default: 'none' },
    wicket: { type: Boolean, default: false },
    legal: { type: Boolean, required: true },
    commentary: { type: String, default: null, maxlength: 300 },
    commentarySource: { type: String, enum: ['gemini', 'fallback', null], default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, seq: 1 });

export const Ball = mongoose.models.Ball ?? mongoose.model('Ball', ballSchema);
