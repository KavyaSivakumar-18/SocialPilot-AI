import path from 'path';
import { fileURLToPath } from 'url';
import { closeDB, connectDB, all } from '../config/db.js';

export async function initializeDatabase() {
  const ok = await connectDB();
  if (!ok) {
    throw new Error('Failed to initialize SQLite database.');
  }
  const tables = all(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
  ).map((r) => r.name);
  console.log(`[SQLite] Ready (${tables.length} tables): ${tables.join(', ')}`);
  return tables;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  initializeDatabase()
    .then(async () => {
      await closeDB();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[SQLite] Initialization failed:', err.message);
      await closeDB();
      process.exit(1);
    });
}
