import { get, run } from '../config/db.js';
import { nowIso, toSqlTimestamp } from '../utils/dbHelpers.js';

export async function createState({ state, userId, platform = 'both', expiresAt }) {
  run('DELETE FROM oauth_states WHERE expires_at <= ?', [nowIso()]);
  run(
    `INSERT INTO oauth_states (state, user_id, platform, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [state, Number(userId), platform, toSqlTimestamp(expiresAt), nowIso()]
  );
}

export async function consumeState(state) {
  const row = get(
    `DELETE FROM oauth_states
     WHERE state = ? AND expires_at > ?
     RETURNING id, state, user_id, platform`,
    [state, nowIso()]
  );
  if (!row) return null;
  return {
    id: row.id,
    state: row.state,
    userId: row.user_id,
    platform: row.platform,
  };
}
