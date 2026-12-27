import jwt from 'jsonwebtoken';

export function createAuthenticate({ jwtSecret }) {
  return function authenticate(req, res, next) {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return res.status(401).json({ error: 'Bearer token required' });

    try {
      const payload = jwt.verify(match[1], jwtSecret);
      req.auth = { userId: payload.sub, role: payload.role };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

export function requireRole(role) {
  return function roleGuard(req, res, next) {
    if (req.auth?.role !== role) return res.status(403).json({ error: 'Forbidden' });
    return next();
  };
}
