import { Ball } from '../models/Ball.js';
import { matchEvents } from './simulator.js';
import { aiService } from './ai.js';

export function createCommentaryBroadcaster({ BallModel = Ball, eventEmitter = matchEvents, ai = aiService, logger = console } = {}) {
  const onBall = (ball) => {
    // This listener intentionally starts asynchronous work without awaiting it in the ball broadcast path.
    void (async () => {
      const result = await ai.generateCommentary(ball);
      try {
        await BallModel.updateOne(
          { matchId: ball.matchId, seq: ball.seq },
          { $set: { commentary: result.text, commentarySource: result.source } },
        );
      } catch (error) {
        logger.error('Could not persist ball commentary:', error);
      }
      eventEmitter.emit('commentary', {
        type: 'commentary',
        matchId: ball.matchId,
        seq: ball.seq,
        commentary: result.text,
        source: result.source,
      });
    })().catch((error) => logger.error('Ball commentary failed:', error));
  };
  eventEmitter.on('ball', onBall);
  return () => eventEmitter.off('ball', onBall);
}
