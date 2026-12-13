import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  idea: text("idea").notNull().default(""),
  genre: text("genre").notNull().default("Kể chuyện đời sống"),
  tone: text("tone").notNull().default("Ấm áp, dễ hiểu"),
  audience: text("audience").notNull().default("Khán giả TikTok / YouTube Shorts"),
  languageMode: text("language_mode", { enum: ["bilingual", "vi", "ja"] }).notNull().default("bilingual"),
  aspect: text("aspect", { enum: ["9:16", "16:9", "1:1"] }).notNull().default("9:16"),
  visualStyle: text("visual_style").notNull().default("Người que 2D"),
  characterBible: text("character_bible").notNull().default(""),
  voiceLang: text("voice_lang", { enum: ["vi-VN", "ja-JP"] }).notNull().default("vi-VN"),
  voiceName: text("voice_name").notNull().default(""),
  museVoiceId: text("muse_voice_id").notNull().default(""),
  voiceRate: real("voice_rate").notNull().default(1),
  voicePitch: real("voice_pitch").notNull().default(1),
  subtitleMode: text("subtitle_mode", { enum: ["bilingual", "vi", "ja", "none"] }).notNull().default("bilingual"),
  caption: text("caption").notNull().default(""),
  hashtags: text("hashtags").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const scenes = sqliteTable("scenes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  position: integer("position").notNull(),
  heading: text("heading").notNull().default(""),
  narrationVi: text("narration_vi").notNull().default(""),
  narrationJa: text("narration_ja").notNull().default(""),
  visual: text("visual").notNull().default(""),
  imagePrompt: text("image_prompt").notNull().default(""),
  videoPrompt: text("video_prompt").notNull().default(""),
  camera: text("camera").notNull().default("Zoom chậm vào nhân vật"),
  durationSec: real("duration_sec").notNull().default(5),
  imageBlobKey: text("image_blob_key"),
  imageUrl: text("image_url"),
  // JSON array of {blobKey,url}: extra keyframe poses (mid-action, end pose).
  // This is only a still-image crossfade fallback, NOT real character motion;
  // the UI labels it as such. Real motion lives in the video clip below.
  motionFrames: text("motion_frames").notNull().default("[]"),
  // Real generated motion clip for the scene (image-to-video via a spawned
  // agent task). videoStatus: none | pending | ready | failed.
  videoBlobKey: text("video_blob_key"),
  videoUrl: text("video_url"),
  videoStatus: text("video_status", { enum: ["none", "pending", "ready", "failed"] }).notNull().default("none"),
  videoError: text("video_error").notNull().default(""),
  // Guards save/fail callbacks so a stale generation task cannot overwrite a
  // newer request (or another database's scene with the same id).
  videoRequestToken: text("video_request_token").notNull().default(""),
  // Queue model: videoStatus "pending" + videoRequestedAt null = queued
  // (waiting its turn); pending + videoRequestedAt set = a generation task
  // is actively running. The server advances the queue itself when a clip
  // lands, so the phone never has to stay open waiting.
  videoRequestedAt: integer("video_requested_at", { mode: "timestamp_ms" }),
  // Staged reference-image file for the queued/active clip request, kept so
  // the server can start the next queued scene without the client re-sending.
  videoReferencePath: text("video_reference_path").notNull().default(""),
  audioBlobKey: text("audio_blob_key"),
  audioUrl: text("audio_url"),
  audioVoiceId: text("audio_voice_id").notNull().default(""),
  audioText: text("audio_text").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
