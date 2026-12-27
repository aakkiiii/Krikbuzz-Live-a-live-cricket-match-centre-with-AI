import { Chat } from '../models/Chat.js';
import { Match } from '../models/Match.js';
import { User } from '../models/User.js';
import { matchEvents } from '../services/simulator.js';
import { moderateChat } from '../services/moderation.js';

export function createChatRateLimiter({ UserModel = User, clock = () => new Date(), limit = 5, windowMs = 10000 } = {}) {
  return async function consume(userId) {
    const now = clock();
    const cutoff = new Date(now.getTime() - windowMs);
    const expiredExpression = {
      $or: [
        { $eq: [{ $ifNull: ['$chatWindowStartedAt', null] }, null] },
        { $lte: ['$chatWindowStartedAt', cutoff] },
      ],
    };
    const updated = await UserModel.findOneAndUpdate(
      {
        _id: userId,
        $or: [
          { chatWindowStartedAt: null },
          { chatWindowStartedAt: { $lte: cutoff } },
          { chatWindowCount: { $lt: limit } },
        ],
      },
      [{ $set: {
        chatWindowStartedAt: { $cond: [expiredExpression, now, '$chatWindowStartedAt'] },
        chatWindowCount: { $cond: [expiredExpression, 1, { $add: [{ $ifNull: ['$chatWindowCount', 0] }, 1] }] },
      } }],
      { new: true, projection: { _id: 1, chatWindowCount: 1, chatWindowStartedAt: 1 } },
    );
    return Boolean(updated);
  };
}

export function createChatController({
  ChatModel = Chat,
  MatchModel = Match,
  UserModel = User,
  moderate = moderateChat,
  eventEmitter = matchEvents,
  consumeRateLimit = createChatRateLimiter({ UserModel }),
} = {}) {
  async function postChat(req, res, next) {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text || text.length > 500) return res.status(400).json({ error: 'text must be between 1 and 500 characters' });
      const match = await MatchModel.findById(req.params.matchId);
      if (!match) return res.status(404).json({ error: 'Match not found' });
      if (!await consumeRateLimit(req.auth.userId)) {
        return res.status(429).json({ error: 'Chat rate limit exceeded', retryAfterSeconds: 10 });
      }

      const moderation = await moderate(text);
      if (moderation.abusive) return res.status(422).json({ error: 'Message was blocked by chat moderation' });
      const userQuery = UserModel.findById(req.auth.userId);
      const user = await userQuery;
      if (!user) return res.status(401).json({ error: 'Authentication required' });

      const chat = await ChatModel.create({
        matchId: req.params.matchId,
        cycle: match.cycle ?? 1,
        userId: req.auth.userId,
        userName: user.name,
        text,
      });
      const message = {
        id: String(chat._id ?? chat.id),
        matchId: chat.matchId,
        cycle: chat.cycle,
        userId: chat.userId,
        userName: chat.userName,
        text: chat.text,
        createdAt: chat.createdAt,
      };
      eventEmitter.emit('chat', { type: 'chat', matchId: req.params.matchId, message });
      return res.status(201).json({ message });
    } catch (error) {
      return next(error);
    }
  }

  return { postChat };
}
