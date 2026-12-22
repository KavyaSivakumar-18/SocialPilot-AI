-- ============================================================
-- SocialPilot AI - SQLite Database Schema
-- Database file: server/database/socialpilot_ai.db
-- Engine: SQLite 3 (WAL mode + foreign keys enabled)
-- ============================================================

PRAGMA foreign_keys = ON;

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  name                   TEXT    NOT NULL,
  email                  TEXT    NOT NULL UNIQUE,
  password               TEXT    NOT NULL,
  default_timezone       TEXT    NOT NULL DEFAULT 'UTC',
  demo_mode              INTEGER NOT NULL DEFAULT 1,
  reset_password_token   TEXT    DEFAULT NULL,
  reset_password_expires TEXT    DEFAULT NULL,
  created_at             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TRIGGER IF NOT EXISTS trg_users_updated_at
  AFTER UPDATE ON users
  FOR EACH ROW
  WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE users SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- 2. social_accounts
CREATE TABLE IF NOT EXISTS social_accounts (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id                INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  platform               TEXT    NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  account_id             TEXT    NOT NULL,
  account_name           TEXT    NOT NULL,
  username               TEXT    NOT NULL DEFAULT '',
  page_id                TEXT    NOT NULL DEFAULT '',
  page_name              TEXT    NOT NULL DEFAULT '',
  profile_picture        TEXT    NOT NULL DEFAULT '',
  account_type           TEXT    NOT NULL DEFAULT 'BUSINESS',
  encrypted_access_token TEXT    NOT NULL,
  token_expires_at       TEXT    DEFAULT NULL,
  is_active              INTEGER NOT NULL DEFAULT 1,
  is_demo                INTEGER NOT NULL DEFAULT 0,
  metadata               TEXT    NOT NULL DEFAULT '{}',
  created_at             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, platform, account_id)
);

CREATE INDEX IF NOT EXISTS idx_social_user_platform_active
  ON social_accounts (user_id, platform, is_active);

CREATE TRIGGER IF NOT EXISTS trg_social_accounts_updated_at
  AFTER UPDATE ON social_accounts
  FOR EACH ROW
  WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE social_accounts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- 3. campaigns
CREATE TABLE IF NOT EXISTS campaigns (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  campaign_name    TEXT    NOT NULL,
  brand_name       TEXT    NOT NULL DEFAULT '',
  industry         TEXT    NOT NULL DEFAULT '',
  topic            TEXT    NOT NULL DEFAULT '',
  target_audience  TEXT    NOT NULL DEFAULT '',
  language         TEXT    NOT NULL DEFAULT 'English',
  tone             TEXT    NOT NULL DEFAULT 'Professional',
  content_type     TEXT    NOT NULL DEFAULT 'Promotional posts',
  platforms        TEXT    NOT NULL DEFAULT '["instagram","facebook"]',
  total_posts      INTEGER NOT NULL DEFAULT 0 CHECK (total_posts >= 0),
  posts_per_day    INTEGER NOT NULL DEFAULT 3 CHECK (posts_per_day >= 1),
  publishing_times TEXT    NOT NULL DEFAULT '["09:00","13:00","18:00"]',
  start_date       TEXT    DEFAULT NULL,
  end_date         TEXT    DEFAULT NULL,
  timezone         TEXT    NOT NULL DEFAULT 'UTC',
  status           TEXT    NOT NULL DEFAULT 'Draft'
                   CHECK (status IN ('Draft', 'Active', 'Scheduled', 'Paused', 'Completed', 'Cancelled')),
  is_demo          INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_campaigns_user_status
  ON campaigns (user_id, status);

CREATE TRIGGER IF NOT EXISTS trg_campaigns_updated_at
  AFTER UPDATE ON campaigns
  FOR EACH ROW
  WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE campaigns SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- 4. posts
CREATE TABLE IF NOT EXISTS posts (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  campaign_id        INTEGER DEFAULT NULL REFERENCES campaigns(id) ON DELETE SET NULL ON UPDATE CASCADE,
  title              TEXT    NOT NULL DEFAULT '',
  caption            TEXT    NOT NULL,
  description        TEXT    NOT NULL DEFAULT '',
  hashtags           TEXT    NOT NULL DEFAULT '[]',
  call_to_action     TEXT    NOT NULL DEFAULT '',
  image_prompt       TEXT    NOT NULL DEFAULT '',
  video_prompt       TEXT    NOT NULL DEFAULT '',
  content_type       TEXT    NOT NULL DEFAULT 'Promotional posts',
  language           TEXT    NOT NULL DEFAULT 'English',
  tone               TEXT    NOT NULL DEFAULT 'Professional',
  media_url          TEXT    NOT NULL DEFAULT '',
  media_type         TEXT    NOT NULL DEFAULT 'none' CHECK (media_type IN ('none', 'image', 'video')),
  platforms          TEXT    NOT NULL DEFAULT '["instagram","facebook"]',
  scheduled_at       TEXT    DEFAULT NULL,
  timezone           TEXT    NOT NULL DEFAULT 'UTC',
  status             TEXT    NOT NULL DEFAULT 'Pending Approval'
                     CHECK (status IN (
                       'Draft',
                       'Generated',
                       'Pending Approval',
                       'Approved',
                       'Scheduled',
                       'Publishing',
                       'Published',
                       'Failed',
                       'Cancelled'
                     )),
  approved_at        TEXT    DEFAULT NULL,
  published_at       TEXT    DEFAULT NULL,
  platform_post_ids  TEXT    NOT NULL DEFAULT '{"instagram":"","facebook":""}',
  platform_responses TEXT    NOT NULL DEFAULT '{}',
  error_message      TEXT    NOT NULL DEFAULT '',
  retry_count        INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  next_retry_at      TEXT    DEFAULT NULL,
  locked_at          TEXT    DEFAULT NULL,
  is_demo            INTEGER NOT NULL DEFAULT 0,
  analytics          TEXT    NOT NULL DEFAULT '{"impressions":null,"reach":null,"likes":null,"comments":null,"shares":null,"lastSyncedAt":null}',
  created_at         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_posts_user_status_created
  ON posts (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_scheduler_due
  ON posts (status, scheduled_at, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_posts_campaign
  ON posts (campaign_id);

CREATE TRIGGER IF NOT EXISTS trg_posts_updated_at
  AFTER UPDATE ON posts
  FOR EACH ROW
  WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE posts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- 5. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  title      TEXT    NOT NULL DEFAULT 'Notification',
  message    TEXT    NOT NULL,
  type       TEXT    NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error')),
  category   TEXT    NOT NULL DEFAULT 'system'
             CHECK (category IN ('generation', 'publishing', 'failure', 'campaign', 'api', 'system')),
  is_read    INTEGER NOT NULL DEFAULT 0,
  metadata   TEXT    NOT NULL DEFAULT '{}',
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read
  ON notifications (user_id, is_read, created_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_notifications_updated_at
  AFTER UPDATE ON notifications
  FOR EACH ROW
  WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE notifications SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- 6. publishing_history
CREATE TABLE IF NOT EXISTS publishing_history (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  post_id          INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE ON UPDATE CASCADE,
  platform         TEXT    NOT NULL CHECK (platform IN ('instagram', 'facebook')),
  status           TEXT    NOT NULL CHECK (status IN ('success', 'failed', 'demo')),
  platform_post_id TEXT    NOT NULL DEFAULT '',
  response         TEXT    NOT NULL DEFAULT '{}',
  error            TEXT    NOT NULL DEFAULT '',
  published_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_pubhist_user_created
  ON publishing_history (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pubhist_post
  ON publishing_history (post_id);

-- 7. media_assets
CREATE TABLE IF NOT EXISTS media_assets (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  post_id      INTEGER DEFAULT NULL REFERENCES posts(id) ON DELETE SET NULL ON UPDATE CASCADE,
  type         TEXT    NOT NULL CHECK (type IN ('image', 'video')),
  url          TEXT    NOT NULL,
  filename     TEXT    NOT NULL,
  mime_type    TEXT    NOT NULL DEFAULT '',
  size         INTEGER NOT NULL DEFAULT 0,
  prompt       TEXT    NOT NULL DEFAULT '',
  aspect_ratio TEXT    NOT NULL DEFAULT '1:1',
  source       TEXT    NOT NULL DEFAULT 'uploaded' CHECK (source IN ('ai-generated', 'uploaded')),
  provider     TEXT    NOT NULL DEFAULT '',
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_media_user_type
  ON media_assets (user_id, type, created_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_media_assets_updated_at
  AFTER UPDATE ON media_assets
  FOR EACH ROW
  WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE media_assets SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

-- 8. oauth_states
CREATE TABLE IF NOT EXISTS oauth_states (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  state      TEXT    NOT NULL UNIQUE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  platform   TEXT    NOT NULL DEFAULT 'both' CHECK (platform IN ('instagram', 'facebook', 'both')),
  expires_at TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_oauth_expires
  ON oauth_states (expires_at);
