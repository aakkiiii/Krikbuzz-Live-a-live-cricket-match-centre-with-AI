import express from 'express';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { createAuthenticate, requireRole } from '../src/middleware/authenticate.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';

function createUserModel() {
  const users = new Map();
  let nextId = 1;

  return {
    findOne({ email }) {
      const user = users.get(email) ?? null;
      return {
        select: async () => user ? { ...user } : null,
        then: (resolve, reject) => Promise.resolve(user ? { ...user } : null).then(resolve, reject),
      };
    },
    async create(input) {
      const user = { ...input, _id: String(nextId++) };
      users.set(input.email, user);
      return { ...user };
    },
  };
}

describe('health endpoint', () => {
  it('returns the exact health contract', async () => {
    const app = createApp({ UserModel: createUserModel(), jwtSecret: secret });
    await request(app).get('/api/health').expect(200, { status: 'ok' });
  });
});

describe('authentication endpoints', () => {
  it('signs up a fan and returns a verifiable bearer token and public user', async () => {
    const app = createApp({ UserModel: createUserModel(), jwtSecret: secret });
    const response = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'Fan@Example.com', password: 'secure-pass-123', name: 'Fan One', role: 'admin' })
      .expect(201);

    expect(response.body).toMatchObject({ user: {
      id: '1', name: 'Fan One', email: 'fan@example.com', role: 'fan',
    } });
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(jwt.verify(response.body.token, secret)).toMatchObject({ sub: '1', role: 'fan' });
  });

  it('accepts bearer JWTs and enforces role checks', async () => {
    const app = express();
    app.get('/fan', createAuthenticate({ jwtSecret: secret }), (req, res) => res.json(req.auth));
    app.get('/admin', createAuthenticate({ jwtSecret: secret }), requireRole('admin'), (req, res) => res.json({ ok: true }));
    const fanToken = jwt.sign({ role: 'fan' }, secret, { subject: 'fan-id' });

    await request(app).get('/fan').expect(401);
    await request(app).get('/fan').set('Authorization', `Bearer ${fanToken}`).expect(200, {
      userId: 'fan-id', role: 'fan',
    });
    await request(app).get('/admin').set('Authorization', `Bearer ${fanToken}`).expect(403);
    await request(app).get('/fan').set('Authorization', 'Bearer invalid').expect(401);
  });

  it('rejects duplicate email and malformed signup input', async () => {
    const app = createApp({ UserModel: createUserModel(), jwtSecret: secret });
    const body = { email: 'fan@example.com', password: 'secure-pass-123', name: 'Fan One' };
    await request(app).post('/api/auth/signup').send(body).expect(201);
    await request(app).post('/api/auth/signup').send(body).expect(409);
    await request(app).post('/api/auth/signup').send({ ...body, password: 'short' }).expect(400);
  });

  it('logs in with the password hash and rejects invalid credentials', async () => {
    const UserModel = createUserModel();
    const passwordHash = await bcrypt.hash('secure-pass-123', 4);
    await UserModel.create({ email: 'fan@example.com', name: 'Fan One', passwordHash, role: 'fan' });
    const app = createApp({ UserModel, jwtSecret: secret });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'FAN@example.com', password: 'secure-pass-123' })
      .expect(200);
    expect(response.body).toMatchObject({ user: { email: 'fan@example.com', role: 'fan' } });
    expect(response.body.token).toEqual(expect.any(String));
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'fan@example.com', password: 'incorrect-password' })
      .expect(401);
  });
});
