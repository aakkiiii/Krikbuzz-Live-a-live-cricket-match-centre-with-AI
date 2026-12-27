import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { User } from '../models/User.js';

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = bucketForRuns(actualRuns);
  const predictedIndex = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIndex = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (predictedIndex === actualIndex) return { status: 'correct', points: 10, actualBucket };
  if (Math.abs(predictedIndex - actualIndex) === 1) return { status: 'adjacent', points: 3, actualBucket };
  return { status: 'wrong', points: 0, actualBucket };
}

async function resolveQuery(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

export function createPredictionService({
  MatchModel = Match,
  BallModel = Ball,
  PredictionModel = Prediction,
  UserModel = User,
  clock = () => new Date(),
} = {}) {
  const settlementQueues = new Map();

  async function settleOverNow({ matchId, cycle, innings, over, force = false }) {
    const filter = { matchId, cycle, innings, over };
    const legalCount = await BallModel.countDocuments({ ...filter, legal: true });
    if (!force && legalCount < 6) return null;

    const balls = await resolveQuery(BallModel.find(filter).sort({ seq: 1 }));
    const actualRuns = balls.reduce((sum, ball) => sum + (ball.runs ?? 0) + (ball.extraRuns ?? 0), 0);
    const pending = await resolveQuery(PredictionModel.find({ ...filter, status: 'pending' }));
    if (!pending.length) return null;

    for (const prediction of pending) {
      const result = scorePrediction(prediction.bucket, actualRuns);
      await PredictionModel.updateOne(
        { _id: prediction._id },
        { $set: { status: result.status, points: result.points, actualRuns, settledAt: clock() } },
      );
    }
    return { matchId, cycle, innings, over, actualRuns, leaderboard: await getLeaderboard(matchId) };
  }

  function settleOver(input) {
    const key = `${input.matchId}:${input.cycle}:${input.innings}:${input.over}`;
    const previous = settlementQueues.get(key) ?? Promise.resolve();
    const task = previous.catch(() => {}).then(() => settleOverNow(input));
    settlementQueues.set(key, task);
    void task.finally(() => {
      if (settlementQueues.get(key) === task) settlementQueues.delete(key);
    }).catch(() => {});
    return task;
  }

  async function settlePredictionsForBall(ball, force = false) {
    return settleOver({
      matchId: ball.matchId,
      cycle: ball.cycle ?? 1,
      innings: ball.innings,
      over: ball.over,
      force,
    });
  }

  async function getLeaderboard(matchId) {
    const match = await MatchModel.findById(matchId);
    if (!match) {
      const error = new Error('Match not found');
      error.status = 404;
      throw error;
    }
    const rows = await PredictionModel.aggregate([
      { $match: { matchId } },
      { $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        exactPredictions: { $sum: { $cond: [{ $eq: ['$status', 'correct'] }, 1, 0] } },
        predictions: { $sum: 1 },
      } },
      { $sort: { points: -1, exactPredictions: -1, _id: 1 } },
    ]);
    const ids = rows.map((row) => row._id);
    const userQuery = UserModel.find({ _id: { $in: ids } });
    const users = await resolveQuery(userQuery);
    const names = new Map(users.map((user) => [String(user._id), user.name]));
    return rows.map((row, index) => ({
      rank: index + 1,
      userId: String(row._id),
      name: names.get(String(row._id)) ?? 'Fan',
      points: row.points,
      exactPredictions: row.exactPredictions,
      predictions: row.predictions,
    }));
  }

  return { settleOver, settlePredictionsForBall, getLeaderboard };
}

export const predictionService = createPredictionService();
