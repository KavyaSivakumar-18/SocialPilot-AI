import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import env from './config/env.js';
import { isDbConnected } from './config/db.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { UPLOADS_ROOT } from './middleware/upload.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import postRoutes from './routes/posts.js';
import campaignRoutes from './routes/campaigns.js';
import aiRoutes from './routes/ai.js';
import mediaRoutes from './routes/media.js';
import scheduleRoutes from './routes/schedule.js';
import accountRoutes from './routes/accounts.js';
import analyticsRoutes from './routes/analytics.js';
import notificationRoutes from './routes/notifications.js';
import settingsRoutes from './routes/settings.js';

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: [env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Static serving for uploaded and AI-generated media assets
app.use('/uploads', express.static(UPLOADS_ROOT));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'SocialPilot AI API',
    database: 'PostgreSQL',
    dbConnected: isDbConnected(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', apiLimiter);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/settings', settingsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
