import env from './config/env.js';
import { closeDB, connectDB } from './config/db.js';
import app from './app.js';
import { startPublishingEngine, stopPublishingEngine } from './services/publishingEngine.js';

async function bootstrap() {
  if (!env.jwtSecret) {
    console.warn(
      '[Config Warning] JWT_SECRET is not set. Copy server/.env.example to server/.env before authenticating.'
    );
  }

  await connectDB();

  const server = app.listen(env.port, () => {
    console.log(`[SocialPilot AI] Backend listening on http://localhost:${env.port}`);
    startPublishingEngine();
  });

  const shutdown = async () => {
    console.log('\n[SocialPilot AI] Shutting down gracefully...');
    stopPublishingEngine();
    await closeDB();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
