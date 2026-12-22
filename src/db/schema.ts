export const DB_NAME = 'tripare_dog_breeds.db';

export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  breed_ids_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS breeds (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  group_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  size_band TEXT NOT NULL,
  avg_weight_kg REAL,
  coat_length TEXT,
  coat_type TEXT,
  hypoallergenic INTEGER,
  thumb_url TEXT,
  medium_url TEXT,
  life_span_label TEXT NOT NULL,
  weight_label TEXT NOT NULL,
  temperament_preview_json TEXT NOT NULL,
  temperament_tags_json TEXT NOT NULL DEFAULT '[]',
  good_with_children INTEGER,
  good_with_dogs INTEGER,
  good_with_strangers INTEGER,
  energy INTEGER,
  apartment_friendly INTEGER,
  trainability INTEGER,
  search_text TEXT NOT NULL,
  detail_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_breeds_group_id ON breeds(group_id);
CREATE INDEX IF NOT EXISTS idx_breeds_name ON breeds(name);

CREATE TABLE IF NOT EXISTS breed_images (
  id TEXT NOT NULL,
  breed_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  url TEXT,
  thumb TEXT,
  medium TEXT,
  large TEXT,
  attribution_json TEXT NOT NULL,
  PRIMARY KEY (breed_id, id),
  FOREIGN KEY (breed_id) REFERENCES breeds(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_breed_images_breed ON breed_images(breed_id, sort_order);

CREATE TABLE IF NOT EXISTS cached_images (
  url TEXT PRIMARY KEY NOT NULL,
  local_path TEXT NOT NULL,
  variant TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  last_accessed_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cached_images_lru ON cached_images(last_accessed_at ASC);

CREATE TABLE IF NOT EXISTS sync_metadata (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_synced_at INTEGER,
  status TEXT NOT NULL,
  total_expected INTEGER NOT NULL DEFAULT 283,
  total_synced INTEGER NOT NULL DEFAULT 0,
  pages_fetched INTEGER NOT NULL DEFAULT 0,
  total_pages INTEGER NOT NULL DEFAULT 6,
  last_error TEXT
);

INSERT OR IGNORE INTO sync_metadata (
  id, last_synced_at, status, total_expected, total_synced, pages_fetched, total_pages, last_error
) VALUES (1, NULL, 'idle', 283, 0, 0, 6, NULL);
`;
