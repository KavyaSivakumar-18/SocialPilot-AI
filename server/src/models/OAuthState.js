import { query } from '../config/db.js';
import { toPgTimestamp } from '../utils/dbHelpers.js';

export async function createState({ state, userId, platform = 'both', expiresAt }) {
  await query('DELETE FROM oauth_states WHERE expires_at <= NOW()');
  await query(
    `INSERT INTO oauth_states (state, user_id, platform, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [state, userId, platform, toPgTimestamp(expiresAt)]
  );
}

export async function consumeState(state) {
  const { rows } = await query(
    `DELETE FROM oauth_states
     WHERE state = $1 AND expires_at > NOW()
     RETURNING id, state, user_id, platform`,
    [state]
  );
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    state: rows[0].state,
    userId: rows[0].user_id,
    platform: rows[0].platform,
  };
}
