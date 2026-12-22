import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import * as UserModel from '../models/User.js';

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required. Please sign in.' });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Authentication token missing.' });
    }
    if (!env.jwtSecret) {
      return res.status(500).json({
        message: 'Backend JWT_SECRET is not configured. Set JWT_SECRET in server/.env.',
      });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await UserModel.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({ message: 'Session is no longer valid. Please sign in again.' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Your session expired. Please sign in again.' });
    }
    return res.status(401).json({ message: 'Invalid authentication token.' });
  }
}
