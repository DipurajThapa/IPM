-- Staff marked for daily work only cannot manage logins, repairers, settings or history.
ALTER TABLE persons ADD COLUMN IF NOT EXISTS desk_limited BOOLEAN NOT NULL DEFAULT FALSE;

-- Guides written or changed on the staff desk. A row with a built-in guide's address replaces that guide.
CREATE TABLE IF NOT EXISTS guide_posts (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  image TEXT,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
