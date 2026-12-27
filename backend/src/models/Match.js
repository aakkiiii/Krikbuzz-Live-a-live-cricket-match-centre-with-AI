import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    _id: { type: String },
    title: { type: String, required: true },
    homeTeam: { type: String, required: true },
    awayTeam: { type: String, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    currentInnings: { type: Number, default: 1, min: 1 },
    cycle: { type: Number, default: 1, min: 1 },
    status: { type: String, enum: ['scheduled', 'live', 'complete'], default: 'live' },
    lastBallSeq: { type: Number, default: 0, min: 0 },
    simulatorLeaseOwner: { type: String, default: null },
    simulatorLeaseUntil: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export const Match = mongoose.models.Match ?? mongoose.model('Match', matchSchema);
