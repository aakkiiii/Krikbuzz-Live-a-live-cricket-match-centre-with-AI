import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';

export function createBallService({ MatchModel = Match, BallModel = Ball, onPersisted = () => {} } = {}) {
  return {
    async persistBall(matchId, ballInput) {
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
    },
  };
}

export const ballService = createBallService();
