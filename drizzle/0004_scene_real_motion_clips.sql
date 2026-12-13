ALTER TABLE scenes ADD COLUMN video_blob_key TEXT;
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN video_url TEXT;
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN video_status TEXT NOT NULL DEFAULT 'none';
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN video_error TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN video_request_token TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE scenes ADD COLUMN video_requested_at INTEGER;
