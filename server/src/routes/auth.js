import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import env from '../config/env.js';
import * as UserModel from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSecureToken, hashToken } from '../utils/crypto.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  defaultTimezone: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const forgotSchema = z.object({
  email: z.string().email(),
});

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(128),
});

function signJwt(userId) {
  if (!env.jwtSecret) {
    throw new AppError(
      'Backend JWT_SECRET is missing. Copy server/.env.example to server/.env and set JWT_SECRET.',
      500
    );
  }
  return jwt.sign({ userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

router.post('/register', authLimiter, validate(registerSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const existing = await UserModel.findByEmail(email);
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const hashedPassword = await bcrypt.hash(req.body.password, 12);
    const user = await UserModel.createUser({
      name: req.body.name.trim(),
      email,
      password: hashedPassword,
      defaultTimezone: req.body.defaultTimezone || 'UTC',
      demoMode: env.allowDemoMode,
    });

    const token = signJwt(user.id);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const userWithPass = await UserModel.findByEmail(email, { includeSecrets: true });
    if (!userWithPass) {
      throw new AppError('Invalid email or password.', 401);
    }
    const ok = await bcrypt.compare(req.body.password, userWithPass.password);
    if (!ok) {
      throw new AppError('Invalid email or password.', 401);
    }

    const user = {
      id: userWithPass.id,
      name: userWithPass.name,
      email: userWithPass.email,
      defaultTimezone: userWithPass.defaultTimezone,
      demoMode: userWithPass.demoMode,
      createdAt: userWithPass.createdAt,
    };

    const token = signJwt(user.id);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', (_req, res) => {
  res.json({ message: 'Signed out successfully.' });
});

router.post('/forgot-password', authLimiter, validate(forgotSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const user = await UserModel.findByEmail(email);

    if (!user) {
      return res.json({
        message: 'If an account with that email exists, password reset instructions have been created.',
      });
    }

    const rawToken = generateSecureToken(24);
    await UserModel.setResetToken(
      user.id,
      hashToken(rawToken),
      new Date(Date.now() + 60 * 60 * 1000)
    );

    const payload = {
      message:
        'A password reset token has been generated. Configure an SMTP email service to deliver reset links in production.',
    };
    if (env.nodeEnv !== 'production') {
      payload.resetToken = rawToken;
    }

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, validate(resetSchema), async (req, res, next) => {
  try {
    const user = await UserModel.findByResetToken(hashToken(req.body.token));
    if (!user) {
      throw new AppError('Invalid or expired password reset token.', 400);
    }

    const hashedPassword = await bcrypt.hash(req.body.password, 12);
    await UserModel.updatePasswordAndClearReset(user.id, hashedPassword);

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
