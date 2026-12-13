DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  idea TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT 'Kể chuyện đời sống',
  tone TEXT NOT NULL DEFAULT 'Ấm áp, dễ hiểu',
  audience TEXT NOT NULL DEFAULT 'Khán giả TikTok / YouTube Shorts',
  language_mode TEXT NOT NULL DEFAULT 'bilingual',
  aspect TEXT NOT NULL DEFAULT '9:16',
  visual_style TEXT NOT NULL DEFAULT 'Người que 2D',
  character_bible TEXT NOT NULL DEFAULT '',
  voice_lang TEXT NOT NULL DEFAULT 'vi-VN',
  voice_name TEXT NOT NULL DEFAULT '',
  voice_rate REAL NOT NULL DEFAULT 1,
  voice_pitch REAL NOT NULL DEFAULT 1,
  subtitle_mode TEXT NOT NULL DEFAULT 'bilingual',
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE scenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  heading TEXT NOT NULL DEFAULT '',
  narration_vi TEXT NOT NULL DEFAULT '',
  narration_ja TEXT NOT NULL DEFAULT '',
  visual TEXT NOT NULL DEFAULT '',
  image_prompt TEXT NOT NULL DEFAULT '',
  video_prompt TEXT NOT NULL DEFAULT '',
  camera TEXT NOT NULL DEFAULT 'Zoom chậm vào nhân vật',
  duration_sec REAL NOT NULL DEFAULT 5,
  image_blob_key TEXT,
  image_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX scenes_project_position_idx ON scenes(project_id, position);
