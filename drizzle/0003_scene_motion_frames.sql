ALTER TABLE scenes ADD COLUMN motion_frames TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN muse_voice_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN audio_blob_key TEXT;
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN audio_url TEXT;
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN audio_voice_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN audio_text TEXT NOT NULL DEFAULT '';
