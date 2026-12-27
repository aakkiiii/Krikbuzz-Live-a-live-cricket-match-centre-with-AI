import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';

export function createBallService({ MatchModel = Match, BallModel = Ball, onPersisted = () => {} } = {}) {
  const queues = new Map();

  async function persistBallNow(matchId, ballInput) {
    // The match document is the atomic per-match sequence allocator.
    const match = await MatchModel.findByIdAndUpdate(
      matchId,
      { $inc: { lastBallSeq: 1 } },
      { new: true, projection: { lastBallSeq: 1 } },
    );
    if (!match) {
      const error = new Error('Match not found');
      error.status = 404;
      throw error;
    }

    const ball = await BallModel.create({
      ...ballInput,
      matchId,
      seq: match.lastBallSeq,
      legal: ballInput.legal ?? !['wide', 'no-ball'].includes(ballInput.extraType ?? 'none'),
    });
    const persisted = ball.toObject ? ball.toObject() : ball;
    onPersisted(persisted);
    return persisted;
  }

  return {
    persistBall(matchId, ballInput) {
      // Keep sequence allocation, persistence, and event emission ordered within this process.
      const previous = queues.get(matchId) ?? Promise.resolve();
      const task = previous.catch(() => {}).then(() => persistBallNow(matchId, ballInput));
      queues.set(matchId, task);
      void task.finally(() => {
        if (queues.get(matchId) === task) queues.delete(matchId);
      }).catch(() => {});
      return task;
    },
  };
}

export const ballService = createBallService();
