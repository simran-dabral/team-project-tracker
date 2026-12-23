import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { httpError } from './http.js';

// Without JWT_SECRET a random one is used, so sign-ins end when the server restarts.
const SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex');

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8, 'must be at least 8 characters').max(72),
});
const registration = credentials.extend({ name: z.string().trim().min(1).max(80) });

export const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

// `users` is a small store: count, findById, findByEmail and create.
export function createAuth(users, { firstRole = 'member', defaultRole = 'member' } = {}) {
  async function userFromToken(token) {
    try {
      const { sub } = jwt.verify(token, SECRET, { algorithms: ['HS256'] });
      return await users.findById(sub);
    } catch {
      return null;
    }
  }

  async function requireUser(req, res, next) {
    const token = req.get('authorization')?.replace(/^Bearer /, '');
    req.user = token ? await userFromToken(token) : null;
    if (!req.user) throw httpError(401, 'Please sign in');
    next();
  }

  const allow = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) throw httpError(403, 'You do not have access to this');
    next();
  };

  const session = (user) => ({
    token: jwt.sign({}, SECRET, { subject: String(user.id), expiresIn: '8h' }),
    user: publicUser(user),
  });

  const router = Router();

  router.post('/register', async (req, res) => {
    const { name, email, password } = registration.parse(req.body);
    if (await users.findByEmail(email)) throw httpError(409, 'This email is already registered');
    const role = (await users.count()) === 0 ? firstRole : defaultRole;
    const passwordHash = await bcrypt.hash(password, 10);
    res.status(201).json(session(await users.create({ name, email, passwordHash, role })));
  });

  router.post('/login', async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const user = await users.findByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw httpError(401, 'Wrong email or password');
    }
    res.json(session(user));
  });

  router.get('/me', requireUser, (req, res) => res.json(publicUser(req.user)));

  return { router, requireUser, allow, userFromToken };
}
