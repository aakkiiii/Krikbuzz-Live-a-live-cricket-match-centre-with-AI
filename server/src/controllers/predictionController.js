import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { User } from '../models/User.js';
import { PREDICTION_BUCKETS, createPredictionService } from '../services/prediction.js';

export function createPredictionController({
  MatchModel = Match,
  BallModel = Ball,
  PredictionModel = Prediction,
  UserModel = User,
  predictionService = createPredictionService({ MatchModel, BallModel, PredictionModel, UserModel }),
} = {}) {
  async function createPrediction(req, res, next) {
    try {
      const { innings, over, bucket } = req.body ?? {};
      if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 0) {
        return res.status(400).json({ error: 'innings and over must be valid non-negative integers' });
      }
      if (!PREDICTION_BUCKETS.includes(bucket)) {
        return res.status(400).json({ error: 'bucket must be 0-5, 6-10, or 11+' });
      }

      const match = await MatchModel.findById(req.params.matchId);
      if (!match) return res.status(404).json({ error: 'Match not found' });
      const cycle = match.cycle ?? 1;
      if (innings !== match.currentInnings) {
        return res.status(409).json({ error: 'Predictions are available only for the current innings' });
      }
      if (await BallModel.exists({ matchId: req.params.matchId, cycle, innings, over })) {
        return res.status(409).json({ error: 'Predictions for this over are locked' });
      }

      const filter = { matchId: req.params.matchId, cycle, innings, over, userId: req.auth.userId };
      if (await PredictionModel.findOne(filter)) {
        return res.status(409).json({ error: 'You already predicted this over' });
      }
      const prediction = await PredictionModel.create({ ...filter, bucket, status: 'pending', points: 0 });
      if (await BallModel.exists({ matchId: req.params.matchId, cycle, innings, over })) {
        await PredictionModel.deleteOne({ _id: prediction._id });
        return res.status(409).json({ error: 'Predictions for this over are locked' });
      }
      return res.status(201).json({
        prediction: {
          id: String(prediction._id ?? prediction.id),
          matchId: prediction.matchId,
          cycle: prediction.cycle,
          innings: prediction.innings,
          over: prediction.over,
          bucket: prediction.bucket,
          status: prediction.status,
          points: prediction.points,
        },
      });
    } catch (error) {
      if (error?.code === 11000) return res.status(409).json({ error: 'You already predicted this over' });
      return next(error);
    }
  }

  async function getLeaderboard(req, res, next) {
    try {
      return res.json({ leaderboard: await predictionService.getLeaderboard(req.params.matchId) });
    } catch (error) {
      return next(error);
    }
  }

  return { createPrediction, getLeaderboard };
}
