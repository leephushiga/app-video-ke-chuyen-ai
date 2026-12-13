import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { Privileged } from "@space/privileged";

// The 10 Muse voices offered by the app (5 Vietnamese + 5 Japanese).
// Keep in sync with MUSE_VOICES in client/src/lib.ts and the allowlist in
// server/src/privileged.ts.
const MUSE_VOICE_LANG: Record<string, "vi" | "ja"> = {
  "avocado_v2:vd3_vd2_r8_rep5k_3492_v068_28k_g5k": "vi",
  "avocado_v2:vd2_smoky_teacup": "vi",
  "avocado_v2:vd2_r8_rep5k_3491_v068_28k_g5k": "vi",
  "avocado_v2:vd2_r8_rep5k_3497_v068_28k_g5k": "vi",
  "avocado_v2:vd2_r8_rep5k_3494_v068_28k_g5k": "vi",
  "avocado_v2:MAI_01_ja_jp_0d7c0b58": "ja",
  "avocado_v2:vdc_6534_ja_jp_4a86a6a2": "ja",
  "avocado_v2:vd3_vd2_r8_rep1k_a134_v068_28k_g5k": "ja",
  "avocado_v2:vd2_r82_rep5k_2191_v068_28k_g5k": "ja",
  "avocado_v2:vdc_12430_ja_jp_ecf34062": "ja",
};
const DEFAULT_MUSE_VOICE: Record<"vi" | "ja", string> = {
  vi: "avocado_v2:vd3_vd2_r8_rep5k_3492_v068_28k_g5k",
  ja: "avocado_v2:MAI_01_ja_jp_0d7c0b58",
};
const VOICE_SAMPLE_TEXT: Record<"vi" | "ja", string> = {
  vi: "Xin chào, đây là giọng kể chuyện của Muse. Hôm nay chúng ta cùng nghe một câu chuyện thật hay nhé.",
  ja: "こんにちは。これはミューズの物語の声です。今日も一緒に素敵な物語を楽しみましょう。",
};

const languageMode = z.enum(["bilingual", "vi", "ja"]);
const aspect = z.enum(["9:16", "16:9", "1:1"]);
const subtitleMode = z.enum(["bilingual", "vi", "ja", "none"]);
const voiceLang = z.enum(["vi-VN", "ja-JP"]);

const projectSettings = {
  title: z.string().trim().max(160).default(""),
  idea: z.string().trim().min(1, "Hãy nhập ý tưởng câu chuyện.").max(4000),
  genre: z.string().trim().min(1).max(120),
  tone: z.string().trim().min(1).max(160),
  audience: z.string().trim().min(1).max(200),
  languageMode,
  aspect,
  visualStyle: z.string().trim().min(1).max(120),
  characterBible: z.string().trim().max(2000).default(""),
  voiceLang,
  voiceName: z.string().max(200).default(""),
  museVoiceId: z.string().max(120).default(""),
  voiceRate: z.number().min(0.6).max(1.6),
  voicePitch: z.number().min(0.5).max(1.8),
  subtitleMode,
};

const sceneResponse = z.object({
  id: z.number(),
  projectId: z.number(),
  position: z.number(),
  heading: z.string(),
  narrationVi: z.string(),
  narrationJa: z.string(),
  visual: z.string(),
  imagePrompt: z.string(),
  videoPrompt: z.string(),
  camera: z.string(),
  durationSec: z.number(),
  imageBlobKey: z.string().nullable(),
  imageUrl: z.string().nullable(),
  motionFrames: z.array(z.object({ blobKey: z.string(), url: z.string() })),
  videoBlobKey: z.string().nullable(),
  videoUrl: z.string().nullable(),
  videoStatus: z.enum(["none", "pending", "ready", "failed"]),
  // True while the clip request is queued behind another scene's clip
  // (pending but its generation task has not started yet).
  videoQueued: z.boolean(),
  videoError: z.string(),
  audioBlobKey: z.string().nullable(),
  audioUrl: z.string().nullable(),
  audioVoiceId: z.string(),
  audioText: z.string(),
});

const projectResponse = z.object({
  id: z.number(),
  title: z.string(),
  idea: z.string(),
  genre: z.string(),
  tone: z.string(),
  audience: z.string(),
  languageMode,
  aspect,
  visualStyle: z.string(),
  characterBible: z.string(),
  voiceLang,
  voiceName: z.string(),
  museVoiceId: z.string(),
  voiceRate: z.number(),
  voicePitch: z.number(),
  subtitleMode,
  caption: z.string(),
  hashtags: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  scenes: z.array(sceneResponse),
});

type ProjectRow = typeof schema.projects.$inferSelect;
type SceneRow = typeof schema.scenes.$inferSelect;

function parseMotionFrames(raw: string): { blobKey: string; url: string }[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is { blobKey: string; url: string } =>
        typeof f === "object" && f !== null && typeof (f as { blobKey?: unknown }).blobKey === "string" && typeof (f as { url?: unknown }).url === "string",
    );
  } catch {
    return [];
  }
}

function mapScene(row: SceneRow): z.infer<typeof sceneResponse> {
  return {
    id: row.id,
    projectId: row.projectId,
    position: row.position,
    heading: row.heading,
    narrationVi: row.narrationVi,
    narrationJa: row.narrationJa,
    visual: row.visual,
    imagePrompt: row.imagePrompt,
    videoPrompt: row.videoPrompt,
    camera: row.camera,
    durationSec: row.durationSec,
    imageBlobKey: row.imageBlobKey,
    imageUrl: row.imageUrl,
    motionFrames: parseMotionFrames(row.motionFrames),
    videoBlobKey: row.videoBlobKey,
    videoUrl: row.videoUrl,
    videoStatus: row.videoStatus,
    videoQueued: row.videoStatus === "pending" && row.videoRequestedAt === null,
    videoError: row.videoError,
    audioBlobKey: row.audioBlobKey,
    audioUrl: row.audioUrl,
    audioVoiceId: row.audioVoiceId,
    audioText: row.audioText,
  };
}

function mapProject(row: ProjectRow, scenes: SceneRow[]): z.infer<typeof projectResponse> {
  return {
    id: row.id,
    title: row.title,
    idea: row.idea,
    genre: row.genre,
    tone: row.tone,
    audience: row.audience,
    languageMode: row.languageMode,
    aspect: row.aspect,
    visualStyle: row.visualStyle,
    characterBible: row.characterBible,
    voiceLang: row.voiceLang,
    voiceName: row.voiceName,
    museVoiceId: row.museVoiceId,
    voiceRate: row.voiceRate,
    voicePitch: row.voicePitch,
    subtitleMode: row.subtitleMode,
    caption: row.caption,
    hashtags: row.hashtags,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    scenes: scenes.map(mapScene),
  };
}

async function loadProject(ctx: Ctx, id: number) {
  const db = ctx.db<typeof schema>();
  const [project] = await db.select().from(schema.projects).where(eq(schema.projects.id, id)).limit(1);
  if (!project) throw new Error("Không tìm thấy dự án này nữa.");
  const scenes = await db
    .select()
    .from(schema.scenes)
    .where(eq(schema.scenes.projectId, id))
    .orderBy(asc(schema.scenes.position), asc(schema.scenes.id));
  return mapProject(project, scenes);
}

async function touchProject(ctx: Ctx, id: number) {
  await ctx.db<typeof schema>().update(schema.projects).set({ updatedAt: new Date() }).where(eq(schema.projects.id, id));
}

function estimateDuration(vi: string, ja: string, voiceLangValue: "vi-VN" | "ja-JP") {
  const text = voiceLangValue === "ja-JP" ? ja : vi;
  const units = voiceLangValue === "ja-JP" ? text.replace(/\s/g, "").length / 8 : text.trim().split(/\s+/).filter(Boolean).length / 2.8;
  return Math.min(18, Math.max(3, Math.round((units + 0.5) * 10) / 10));
}

function styleDirection(style: string) {
  const map: Record<string, string> = {
    "Người que 2D": "minimal 2D stick-figure storybook animation still, clean black line art, simple expressive faces, flat colors, generous negative space, charming hand-drawn educational video look",
    "Anime Nhật": "warm Japanese anime film still, clean cel shading, expressive characters, detailed background, soft cinematic light",
    "Màu nước thiếu nhi": "gentle children's picture-book watercolor illustration, visible paper texture, soft edges, warm colors",
    "3D điện ảnh": "polished 3D animated film still, cinematic lighting, detailed materials, expressive stylized characters",
    "Cắt giấy": "layered paper-cut collage illustration, textured colored paper, visible cut edges, playful depth",
    "Truyện tranh": "bold comic-book panel illustration, ink outlines, halftone shading, dynamic composition",
    "Hiện thực điện ảnh": "cinematic live-action film still, natural skin texture, dramatic practical lighting, shallow depth of field",
    "Pixel art": "detailed pixel-art scene, limited warm palette, crisp pixels, nostalgic game illustration",
  };
  return map[style] ?? `${style} illustration`;
}

const generatedSceneSchema = z.object({
  heading: z.string().min(1).max(160),
  narrationVi: z.string().min(1).max(700),
  narrationJa: z.string().min(1).max(700),
  visual: z.string().min(1).max(700),
  imagePrompt: z.string().min(1).max(1600),
  videoPrompt: z.string().min(1).max(1200),
  camera: z.string().min(1).max(200),
});

async function generateScript(
  ctx: Ctx,
  input: {
    idea: string;
    genre: string;
    tone: string;
    audience: string;
    languageMode: "bilingual" | "vi" | "ja";
    aspect: "9:16" | "16:9" | "1:1";
    visualStyle: string;
    characterBible: string;
    sceneCount: number;
    targetSeconds: number;
  },
) {
  const schemaForScenes = z.object({
    title: z.string().min(1).max(160),
    hook: z.string().min(1).max(300),
    characterBible: z.string().min(1).max(2000),
    scenes: z.array(generatedSceneSchema).length(input.sceneCount),
    caption: z.string().min(1).max(1200),
    hashtags: z.string().min(1).max(500),
  });
  const perScene = Math.max(3, Math.round(input.targetSeconds / input.sceneCount));
  return ctx.inference.complete(
    `Bạn là biên kịch và đạo diễn video kể chuyện ngắn. Hãy sáng tác một câu chuyện gốc, mạch lạc, có mở đầu gây tò mò trong 3 giây đầu, xung đột leo thang, cao trào và kết thúc thỏa đáng; tránh sao chép tác phẩm có bản quyền.

Ý tưởng của người dùng: ${input.idea}
Thể loại: ${input.genre}
Giọng điệu: ${input.tone}
Khán giả: ${input.audience}
Định dạng khung hình: ${input.aspect}
Phong cách hình ảnh: ${input.visualStyle} (${styleDirection(input.visualStyle)})
Số cảnh bắt buộc: ${input.sceneCount}; tổng thời lượng mục tiêu khoảng ${input.targetSeconds} giây, mỗi cảnh khoảng ${perScene} giây.
Hồ sơ nhân vật người dùng đã khóa (nếu trống, hãy tự tạo thật cụ thể): ${input.characterBible || "(chưa có)"}

Yêu cầu từng cảnh:
- heading: tên cảnh ngắn bằng tiếng Việt.
- narrationVi: lời kể tiếng Việt tự nhiên để đọc thành tiếng, khoảng ${Math.max(10, Math.round(perScene * 1.8))}-${Math.round(perScene * 2.4)} từ, không ghi nhãn người nói, không lặp nguyên văn ý tưởng.
- narrationJa: bản tiếng Nhật tự nhiên tương đương narrationVi, dễ nghe, giữ đúng tên riêng và sắc thái; nếu câu chuyện học tiếng Nhật thì dùng cấp độ phù hợp với ý tưởng.
- visual: mô tả tiếng Việt một khoảnh khắc hình ảnh duy nhất, một hành động chính rõ ràng, bối cảnh và cảm xúc.
- imagePrompt: prompt tiếng Anh hoàn chỉnh cho một ảnh tĩnh. Bắt buộc lặp lại nguyên văn phần mô tả ngoại hình/trang phục cố định của nhân vật chính trong mọi cảnh để nhất quán, nêu phong cách, bố cục ${input.aspect}, ánh sáng, cảm xúc. Không chữ, không logo, không watermark trong ảnh.
- videoPrompt: prompt tiếng Anh cho clip chuyển động thật từ ảnh cảnh này: chỉ một hành động chính do chính nhân vật thực hiện (tay, chân, đầu, thân, biểu cảm thay đổi rõ từ đầu đến cuối), máy quay gần như đứng yên — tuyệt đối không dùng zoom/pan máy quay thay cho cử động nhân vật, giữ nguyên nhân vật/trang phục/bối cảnh, không biến hình, không chữ.
- camera: chỉ dẫn máy quay ngắn bằng tiếng Việt.
characterBible: hồ sơ khóa nhân vật bằng tiếng Anh thật cụ thể gồm tên, tuổi/giới tính nếu phù hợp, khuôn mặt, tóc, trang phục, màu sắc, vật bất ly thân và phong cách vẽ; đây là đoạn sẽ lặp lại trong mọi prompt ảnh.
caption: caption đăng video bằng tiếng Việt có câu hỏi gợi bình luận ở cuối. hashtags: 5-8 hashtag liên quan.`,
    { schema: schemaForScenes, timeout_secs: 240 },
  );
}

async function insertGeneratedScenes(
  ctx: Ctx,
  projectId: number,
  scenes: z.infer<typeof generatedSceneSchema>[],
  voiceLangValue: "vi-VN" | "ja-JP",
) {
  const db = ctx.db<typeof schema>();
  for (const [index, scene] of scenes.entries()) {
    await db.insert(schema.scenes).values({
      projectId,
      position: index + 1,
      heading: scene.heading,
      narrationVi: scene.narrationVi,
      narrationJa: scene.narrationJa,
      visual: scene.visual,
      imagePrompt: scene.imagePrompt,
      videoPrompt: scene.videoPrompt,
      camera: scene.camera,
      durationSec: estimateDuration(scene.narrationVi, scene.narrationJa, voiceLangValue),
    });
  }
}

async function deleteBlobIfUnused(ctx: Ctx, key: string | null, exceptSceneId?: number) {
  if (!key) return;
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.scenes);
  const stillUsed = rows.some(
    (row) =>
      row.id !== exceptSceneId &&
      (row.imageBlobKey === key || row.audioBlobKey === key || row.videoBlobKey === key || parseMotionFrames(row.motionFrames).some((f) => f.blobKey === key)),
  );
  if (stillUsed) return;
  await ctx.blobs.delete(key).catch(() => undefined);
}

async function deleteMotionBlobs(ctx: Ctx, frames: { blobKey: string }[], exceptSceneId?: number) {
  for (const frame of frames) await deleteBlobIfUnused(ctx, frame.blobKey, exceptSceneId);
}

function sceneImagePrompt(project: z.infer<typeof projectResponse>, scene: SceneRow, poseDirection?: string) {
  const basePrompt = scene.imagePrompt.trim() || scene.visual.trim() || scene.narrationVi.trim();
  return [
    styleDirection(project.visualStyle),
    project.characterBible ? `Locked main character design, keep exactly consistent: ${project.characterBible}` : "",
    `Scene: ${basePrompt}`,
    scene.videoPrompt.trim() ? `Action being performed: ${scene.videoPrompt.trim()}` : "",
    poseDirection ?? "",
    `Composition for ${project.aspect} video frame, clear main subject, one main action, expressive storytelling moment.`,
    "No text, no subtitles, no speech bubbles, no logo, no watermark, no border.",
  ]
    .filter(Boolean)
    .join("\n");
}

function orientationFor(aspect: "9:16" | "16:9" | "1:1") {
  return aspect === "9:16" ? "portrait" : aspect === "16:9" ? "landscape" : "square";
}

function decodeBase64(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Fields that wipe a scene's real-motion clip (used when its image changes,
// so a stale clip never plays over a different picture).
const clearedClip = {
  videoBlobKey: null,
  videoUrl: null,
  videoStatus: "none" as const,
  videoError: "",
  videoRequestToken: "",
  videoRequestedAt: null,
  videoReferencePath: "",
};

/**
 * English generation prompt for one scene's real-motion clip. The user
 * rejected still-image crossfades and camera zoom as "motion", so the prompt
 * demands true subject animation and forbids zoom/pan substitutes.
 */
function sceneClipPrompt(project: z.infer<typeof projectResponse>, scene: SceneRow, hasReference: boolean) {
  const framing =
    project.aspect === "9:16" ? "vertical 9:16 framing" : project.aspect === "16:9" ? "horizontal 16:9 framing" : "square 1:1 framing";
  const action = scene.videoPrompt.trim() || scene.visual.trim() || scene.narrationVi.trim();
  return [
    `${styleDirection(project.visualStyle)}, animated video clip, ${framing}.`,
    hasReference
      ? "Animate the attached reference image: it is the first frame, with the exact character design, outfit, colors, background and composition to keep throughout."
      : project.characterBible
        ? `Locked main character design, keep exactly consistent: ${project.characterBible}`
        : "",
    scene.visual.trim() ? `Scene: ${scene.visual.trim()}` : "",
    `One main action, performed with real body motion from start to finish: ${action}`,
    "The character truly moves: arms, legs, head, body and facial expression travel through the action with natural timing. This must be real character animation, not a camera zoom, not a pan, and not a slideshow or crossfade of still images. Keep the camera mostly still with at most a very gentle drift.",
    "Keep the exact same character(s), face, outfit, colors, props and background for the whole clip. No morphing, no extra limbs, no new characters appearing or disappearing.",
    "No text, no subtitles, no speech bubbles, no logo, no watermark. No dialogue, no singing, no music.",
  ]
    .filter(Boolean)
    .join("\n");
}

function sceneClipTaskMessage(input: {
  slug: string;
  project: z.infer<typeof projectResponse>;
  scene: SceneRow;
  token: string;
  referencePath: string | null;
}) {
  const { slug, project, scene, token, referencePath } = input;
  const targetSeconds = Math.min(10, Math.max(4, Math.round(scene.durationSec)));
  return [
    `Tạo MỘT clip chuyển động nhân vật THẬT cho một cảnh của app kể chuyện (space "${slug}"), rồi lưu clip về app. Đây là việc nền do app giao; không nhắn tin cho người dùng, không sửa code app, không tạo thêm clip nào khác.`,
    "",
    `Dự án: "${project.title}" · Cảnh ${scene.position}: ${scene.heading} · Khung hình ${project.aspect} · Phong cách: ${project.visualStyle} · Thời lượng cảnh trong app: ${scene.durationSec}s (clip đích khoảng ${targetSeconds} giây).`,
    referencePath
      ? `Ảnh tham chiếu của cảnh (khung đầu + khóa nhân vật/bối cảnh): ${referencePath}\nBắt buộc truyền ảnh này vào công cụ tạo video làm ảnh tham chiếu/khung đầu, và giữ nguyên nhân vật, trang phục, màu sắc, bối cảnh, bố cục của ảnh trong suốt clip.`
      : "Cảnh chưa có ảnh tham chiếu: tạo clip từ prompt bên dưới, giữ đúng hồ sơ khóa nhân vật trong prompt.",
    "",
    "Prompt tạo video (dùng nguyên văn, có thể bổ sung chi tiết chuyển động nhưng không đổi nhân vật/bối cảnh/hành động chính):",
    sceneClipPrompt(project, scene, Boolean(referencePath)),
    "",
    "Yêu cầu bắt buộc:",
    "- Nhân vật phải CỬ ĐỘNG THẬT theo hành động chính: tay, chân, đầu, thân và biểu cảm thay đổi rõ ràng từ đầu đến cuối clip. Zoom/pan máy quay, chuyển ảnh, crossfade ảnh tĩnh KHÔNG được tính là chuyển động và không được dùng thay cho cử động nhân vật.",
    "- Chỉ một hành động chính, máy quay gần như đứng yên. Không biến hình, không thêm/bớt nhân vật hay đạo cụ, không chữ/phụ đề/logo/watermark, không thoại/nhạc.",
    "- Chỉ gọi công cụ tạo video tối đa 2 lần cho cảnh này, và lần thứ hai chỉ khi lần đầu lỗi kỹ thuật tạm thời. Nếu hết hạn mức tạo video hoặc công cụ báo lỗi không tự hồi phục được: dừng ngay, không thử lại vòng lặp.",
    "- Tạo xong, kiểm chứng thật trước khi lưu: ffprobe thời lượng/kích thước file, trích 3 khung hình ở khoảng 0,2 giây, giữa clip và cuối clip rồi xem trực tiếp. Nhân vật ở 3 khung phải ở tư thế khác nhau rõ rệt do đang thực hiện hành động. Nếu clip chỉ zoom khung với nhân vật đứng yên, hoặc nhân vật biến hình nặng/mất nhất quán, coi như thất bại: không lưu clip đó.",
    "- Nếu file clip lớn hơn khoảng 30 MB, nén lại bằng ffmpeg (bỏ audio, crf khoảng 23, giữ nguyên tỉ lệ khung hình) rồi mới lưu bản đã nén.",
    "",
    `Khi clip đạt yêu cầu, lưu về app bằng artifact.invoke_action với slug "${slug}", action "saveSceneClip", args: {"id": ${scene.id}, "token": "${token}", "videoBase64": {"$file": "<đường dẫn tuyệt đối của file clip>"}, "mimeType": "video/mp4"}.`,
    `Nếu không tạo được clip đạt yêu cầu vì bất kỳ lý do nào, gọi artifact.invoke_action với slug "${slug}", action "failSceneClip", args: {"id": ${scene.id}, "token": "${token}", "error": "<lý do ngắn gọn bằng tiếng Việt>"} rồi dừng.`,
    "Chỉ một trong hai action trên được gọi để kết thúc việc này. Nếu saveSceneClip báo cảnh đã có clip rồi thì dừng, không gọi thêm failSceneClip.",
  ].join("\n");
}

// --- Server-side clip queue -------------------------------------------------
// One clip generates at a time per project (each takes minutes and counts
// against the video quota), but the queue lives here, not on the phone: the
// client only enqueues scenes, then may close the app. saveSceneClip /
// failSceneClip advance the queue; getProject self-heals it if a task died.

const CLIP_ACTIVE_STALE_MS = 25 * 60 * 1000;

async function startNextQueuedClip(ctx: Ctx, projectId: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  for (;;) {
    const scenes = await db
      .select()
      .from(schema.scenes)
      .where(eq(schema.scenes.projectId, projectId))
      .orderBy(asc(schema.scenes.position), asc(schema.scenes.id));
    const active = scenes.find((s) => s.videoStatus === "pending" && s.videoRequestedAt !== null);
    if (active?.videoRequestedAt && Date.now() - active.videoRequestedAt.getTime() < CLIP_ACTIVE_STALE_MS) {
      return; // a clip is already generating; its save/fail will advance us
    }
    if (active) {
      // The generation task died without reporting (or ran far too long).
      // Fail it so the queue is never stuck behind a ghost.
      await db
        .update(schema.scenes)
        .set({
          videoStatus: "failed",
          videoError: "Tạo clip quá lâu không có kết quả nên app đã dừng chờ. Hãy bấm tạo lại clip cho cảnh này.",
          videoRequestToken: "",
          videoRequestedAt: null,
          videoReferencePath: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.scenes.id, active.id));
      continue;
    }
    const next = scenes.find((s) => s.videoStatus === "pending" && s.videoRequestedAt === null && s.videoRequestToken);
    if (!next) return;
    const project = await loadProject(ctx, projectId);
    await db
      .update(schema.scenes)
      .set({ videoRequestedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.scenes.id, next.id));
    const spawned = await ctx.agent.spawnTask(
      sceneClipTaskMessage({
        slug: ctx.slug,
        project,
        scene: next,
        token: next.videoRequestToken,
        referencePath: next.videoReferencePath || null,
      }),
      { expectsAction: "saveSceneClip", dedupeKey: `scene-clip-${next.id}-${next.videoRequestToken}` },
    );
    if (spawned.ok) return;
    await db
      .update(schema.scenes)
      .set({
        videoStatus: "failed",
        videoError: `Không khởi động được việc tạo clip: ${spawned.error}`.slice(0, 500),
        videoRequestToken: "",
        videoRequestedAt: null,
        videoReferencePath: "",
        updatedAt: new Date(),
      })
      .where(eq(schema.scenes.id, next.id));
    // loop: try the following queued scene
  }
}

async function failQueuedClips(ctx: Ctx, projectId: number, error: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  const scenes = await db.select().from(schema.scenes).where(eq(schema.scenes.projectId, projectId));
  for (const scene of scenes) {
    if (scene.videoStatus === "pending" && scene.videoRequestedAt === null) {
      await db
        .update(schema.scenes)
        .set({ videoStatus: "failed", videoError: error, videoRequestToken: "", videoReferencePath: "", updatedAt: new Date() })
        .where(eq(schema.scenes.id, scene.id));
    }
  }
}

export const Actions = {
  listProjects: defineAction({
    description: "Lists all story-video projects with their scenes, newest updated first.",
    request: z.object({}),
    response: z.object({ projects: z.array(projectResponse) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const projects = await db.select().from(schema.projects).orderBy(desc(schema.projects.updatedAt), desc(schema.projects.id));
      const scenes = await db.select().from(schema.scenes).orderBy(asc(schema.scenes.position), asc(schema.scenes.id));
      return { projects: projects.map((project) => mapProject(project, scenes.filter((s) => s.projectId === project.id))) };
    },
  }),

  getProject: defineAction({
    description: "Loads one project with its scenes; used to poll background clip progress without reloading the whole library. Also nudges the server-side clip queue if it stalled.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      // Self-heal: if scenes are queued but nothing is generating (e.g. a
      // generation task died), start the next one. No-op otherwise.
      await startNextQueuedClip(ctx, args.id).catch(() => undefined);
      return { project: await loadProject(ctx, args.id) };
    },
  }),

  suggestTopics: defineAction({
    description: "Suggests original story-video topics for a niche, genre, and tone.",
    request: z.object({
      niche: z.string().trim().min(1, "Hãy nhập ngách hoặc chủ đề muốn khai thác.").max(500),
      genre: z.string().trim().min(1).max(120),
      tone: z.string().trim().min(1).max(160),
    }),
    response: z.object({
      topics: z.array(z.object({ title: z.string(), idea: z.string(), hook: z.string() })).min(1),
    }),
    async handler(ctx, args) {
      return ctx.inference.complete(
        `Gợi ý 6 ý tưởng video kể chuyện ngắn gốc, dễ sản xuất bằng ảnh AI nhất quán nhân vật. Ngách/chủ đề: ${args.niche}. Thể loại: ${args.genre}. Giọng điệu: ${args.tone}. Mỗi ý tưởng gồm tiêu đề tiếng Việt hấp dẫn nhưng không giật tít lừa dối, ý tưởng 2-3 câu có nhân vật/xung đột/kết, và hook mở đầu đọc trong 3 giây. Tránh sao chép phim/truyện có bản quyền.`,
        {
          schema: z.object({
            topics: z.array(z.object({ title: z.string().min(1).max(160), idea: z.string().min(1).max(700), hook: z.string().min(1).max(300) })).length(6),
          }),
          timeout_secs: 180,
        },
      );
    },
  }),

  generateProject: defineAction({
    description: "Creates a project and uses AI to write its full bilingual scene script.",
    request: z.object({ ...projectSettings, sceneCount: z.number().int().min(4).max(20), targetSeconds: z.number().int().min(20).max(600) }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const generated = await generateScript(ctx, args);
      const db = ctx.db<typeof schema>();
      const [project] = await db
        .insert(schema.projects)
        .values({
          title: args.title || generated.title,
          idea: args.idea,
          genre: args.genre,
          tone: args.tone,
          audience: args.audience,
          languageMode: args.languageMode,
          aspect: args.aspect,
          visualStyle: args.visualStyle,
          characterBible: args.characterBible || generated.characterBible,
          voiceLang: args.voiceLang,
          voiceName: args.voiceName,
          museVoiceId: args.museVoiceId,
          voiceRate: args.voiceRate,
          voicePitch: args.voicePitch,
          subtitleMode: args.subtitleMode,
          caption: generated.caption,
          hashtags: generated.hashtags,
        })
        .returning();
      if (!project) throw new Error("Không tạo được dự án.");
      await insertGeneratedScenes(ctx, project.id, generated.scenes, args.voiceLang);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, project.id) };
    },
  }),

  createBlankProject: defineAction({
    description: "Creates a blank story-video project with one editable scene.",
    request: z.object({ ...projectSettings }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [project] = await db
        .insert(schema.projects)
        .values({ ...args, title: args.title || "Dự án chưa đặt tên" })
        .returning();
      if (!project) throw new Error("Không tạo được dự án.");
      await db.insert(schema.scenes).values({ projectId: project.id, position: 1, heading: "Cảnh mở đầu", narrationVi: "", narrationJa: "", visual: "", imagePrompt: "", videoPrompt: "" });
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, project.id) };
    },
  }),

  updateProject: defineAction({
    description: "Updates a project's story, style, voice, subtitle, and caption settings.",
    request: z.object({
      id: z.number().int().positive(),
      ...projectSettings,
      title: z.string().trim().min(1, "Tiêu đề không được để trống.").max(160),
      caption: z.string().max(2000),
      hashtags: z.string().max(800),
    }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const { id, ...values } = args;
      const db = ctx.db<typeof schema>();
      const [updated] = await db.update(schema.projects).set({ ...values, updatedAt: new Date() }).where(eq(schema.projects.id, id)).returning();
      if (!updated) throw new Error("Không tìm thấy dự án này nữa.");
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, id) };
    },
  }),

  deleteProject: defineAction({
    description: "Deletes a project and all of its scenes.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const scenes = await db.select().from(schema.scenes).where(eq(schema.scenes.projectId, args.id));
      await db.delete(schema.scenes).where(eq(schema.scenes.projectId, args.id));
      await db.delete(schema.projects).where(eq(schema.projects.id, args.id));
      for (const scene of scenes) {
        await deleteBlobIfUnused(ctx, scene.imageBlobKey);
        await deleteMotionBlobs(ctx, parseMotionFrames(scene.motionFrames));
        await deleteBlobIfUnused(ctx, scene.videoBlobKey);
        await deleteBlobIfUnused(ctx, scene.audioBlobKey);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  duplicateProject: defineAction({
    description: "Duplicates a project including all scenes and image references.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const source = await loadProject(ctx, args.id);
      const db = ctx.db<typeof schema>();
      const [project] = await db
        .insert(schema.projects)
        .values({
          title: `${source.title} (bản sao)`.slice(0, 160),
          idea: source.idea,
          genre: source.genre,
          tone: source.tone,
          audience: source.audience,
          languageMode: source.languageMode,
          aspect: source.aspect,
          visualStyle: source.visualStyle,
          characterBible: source.characterBible,
          voiceLang: source.voiceLang,
          voiceName: source.voiceName,
          museVoiceId: source.museVoiceId,
          voiceRate: source.voiceRate,
          voicePitch: source.voicePitch,
          subtitleMode: source.subtitleMode,
          caption: source.caption,
          hashtags: source.hashtags,
        })
        .returning();
      if (!project) throw new Error("Không nhân bản được dự án.");
      for (const scene of source.scenes) {
        await db.insert(schema.scenes).values({
          projectId: project.id,
          position: scene.position,
          heading: scene.heading,
          narrationVi: scene.narrationVi,
          narrationJa: scene.narrationJa,
          visual: scene.visual,
          imagePrompt: scene.imagePrompt,
          videoPrompt: scene.videoPrompt,
          camera: scene.camera,
          durationSec: scene.durationSec,
          imageBlobKey: scene.imageBlobKey,
          imageUrl: scene.imageUrl,
          motionFrames: JSON.stringify(scene.motionFrames),
          videoBlobKey: scene.videoBlobKey,
          videoUrl: scene.videoUrl,
          videoStatus: scene.videoUrl ? ("ready" as const) : ("none" as const),
          audioBlobKey: scene.audioBlobKey,
          audioUrl: scene.audioUrl,
          audioVoiceId: scene.audioVoiceId,
          audioText: scene.audioText,
        });
      }
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, project.id) };
    },
  }),

  regenerateScript: defineAction({
    description: "Replaces a project's scenes with a newly AI-written script from its saved idea and settings.",
    request: z.object({ id: z.number().int().positive(), sceneCount: z.number().int().min(4).max(20), targetSeconds: z.number().int().min(20).max(600) }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const source = await loadProject(ctx, args.id);
      const generated = await generateScript(ctx, { ...source, sceneCount: args.sceneCount, targetSeconds: args.targetSeconds });
      const db = ctx.db<typeof schema>();
      const oldScenes = await db.select().from(schema.scenes).where(eq(schema.scenes.projectId, args.id));
      await db.delete(schema.scenes).where(eq(schema.scenes.projectId, args.id));
      await db
        .update(schema.projects)
        .set({
          title: generated.title,
          characterBible: source.characterBible || generated.characterBible,
          caption: generated.caption,
          hashtags: generated.hashtags,
          updatedAt: new Date(),
        })
        .where(eq(schema.projects.id, args.id));
      await insertGeneratedScenes(ctx, args.id, generated.scenes, source.voiceLang);
      for (const scene of oldScenes) {
        await deleteBlobIfUnused(ctx, scene.imageBlobKey);
        await deleteMotionBlobs(ctx, parseMotionFrames(scene.motionFrames));
        await deleteBlobIfUnused(ctx, scene.videoBlobKey);
        await deleteBlobIfUnused(ctx, scene.audioBlobKey);
      }
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, args.id) };
    },
  }),

  addScene: defineAction({
    description: "Adds a blank scene to the end of a project.",
    request: z.object({ projectId: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const project = await loadProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.scenes).values({
        projectId: args.projectId,
        position: project.scenes.length + 1,
        heading: `Cảnh ${project.scenes.length + 1}`,
        narrationVi: "",
        narrationJa: "",
        visual: "",
        imagePrompt: "",
        videoPrompt: "",
      });
      await touchProject(ctx, args.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, args.projectId) };
    },
  }),

  updateScene: defineAction({
    description: "Updates one scene's narration, visual direction, prompts, camera, and duration.",
    request: z.object({
      id: z.number().int().positive(),
      heading: z.string().trim().max(160),
      narrationVi: z.string().max(1500),
      narrationJa: z.string().max(1500),
      visual: z.string().max(1500),
      imagePrompt: z.string().max(3000),
      videoPrompt: z.string().max(3000),
      camera: z.string().trim().max(200),
      durationSec: z.number().min(1).max(60),
    }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const { id, ...values } = args;
      const db = ctx.db<typeof schema>();
      const [scene] = await db.update(schema.scenes).set({ ...values, updatedAt: new Date() }).where(eq(schema.scenes.id, id)).returning();
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  deleteScene: defineAction({
    description: "Deletes one scene and renumbers the remaining scenes.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      await db.delete(schema.scenes).where(eq(schema.scenes.id, args.id));
      const rest = await db.select().from(schema.scenes).where(eq(schema.scenes.projectId, scene.projectId)).orderBy(asc(schema.scenes.position), asc(schema.scenes.id));
      for (const [index, row] of rest.entries()) {
        await db.update(schema.scenes).set({ position: index + 1 }).where(eq(schema.scenes.id, row.id));
      }
      await deleteBlobIfUnused(ctx, scene.imageBlobKey);
      await deleteMotionBlobs(ctx, parseMotionFrames(scene.motionFrames));
      await deleteBlobIfUnused(ctx, scene.videoBlobKey);
      await deleteBlobIfUnused(ctx, scene.audioBlobKey);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  duplicateScene: defineAction({
    description: "Duplicates one scene directly after the original.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const siblings = await db.select().from(schema.scenes).where(eq(schema.scenes.projectId, scene.projectId)).orderBy(asc(schema.scenes.position), asc(schema.scenes.id));
      for (const row of siblings.filter((s) => s.position > scene.position)) {
        await db.update(schema.scenes).set({ position: row.position + 1 }).where(eq(schema.scenes.id, row.id));
      }
      await db.insert(schema.scenes).values({
        projectId: scene.projectId,
        position: scene.position + 1,
        heading: `${scene.heading} (bản sao)`.slice(0, 160),
        narrationVi: scene.narrationVi,
        narrationJa: scene.narrationJa,
        visual: scene.visual,
        imagePrompt: scene.imagePrompt,
        videoPrompt: scene.videoPrompt,
        camera: scene.camera,
        durationSec: scene.durationSec,
        imageBlobKey: scene.imageBlobKey,
        imageUrl: scene.imageUrl,
        motionFrames: scene.motionFrames,
        videoBlobKey: scene.videoBlobKey,
        videoUrl: scene.videoUrl,
        videoStatus: scene.videoUrl ? ("ready" as const) : ("none" as const),
        audioBlobKey: scene.audioBlobKey,
        audioUrl: scene.audioUrl,
        audioVoiceId: scene.audioVoiceId,
        audioText: scene.audioText,
      });
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  moveScene: defineAction({
    description: "Moves one scene up or down in the storyboard.",
    request: z.object({ id: z.number().int().positive(), direction: z.enum(["up", "down"]) }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const siblings = await db.select().from(schema.scenes).where(eq(schema.scenes.projectId, scene.projectId)).orderBy(asc(schema.scenes.position), asc(schema.scenes.id));
      const index = siblings.findIndex((s) => s.id === scene.id);
      const swapIndex = args.direction === "up" ? index - 1 : index + 1;
      const other = siblings[swapIndex];
      if (other) {
        await db.update(schema.scenes).set({ position: other.position }).where(eq(schema.scenes.id, scene.id));
        await db.update(schema.scenes).set({ position: scene.position }).where(eq(schema.scenes.id, other.id));
        await touchProject(ctx, scene.projectId);
      }
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  rewriteScene: defineAction({
    description: "Uses AI to rewrite one scene according to a user instruction while keeping story continuity.",
    request: z.object({ id: z.number().int().positive(), instruction: z.string().trim().min(1, "Hãy nhập yêu cầu viết lại.").max(1000) }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const project = await loadProject(ctx, scene.projectId);
      const context = project.scenes.map((s) => `${s.position}. ${s.heading}: ${s.narrationVi}`).join("\n");
      const rewritten = await ctx.inference.complete(
        `Viết lại cảnh ${scene.position} trong video kể chuyện "${project.title}" theo yêu cầu: ${args.instruction}\nThể loại: ${project.genre}. Giọng điệu: ${project.tone}. Phong cách: ${project.visualStyle}. Khung hình: ${project.aspect}.\nHồ sơ khóa nhân vật: ${project.characterBible}\nToàn bộ mạch truyện hiện tại:\n${context}\nCảnh hiện tại: tiêu đề=${scene.heading}; lời Việt=${scene.narrationVi}; lời Nhật=${scene.narrationJa}; hình ảnh=${scene.visual}.\nGiữ tính liên tục, một hành động hình ảnh chính, lời kể đọc thành tiếng tự nhiên, bản Nhật tương đương. imagePrompt/videoPrompt bằng tiếng Anh, lặp lại ngoại hình/trang phục cố định, không chữ/logo/watermark.`,
        { schema: generatedSceneSchema, timeout_secs: 180 },
      );
      await db
        .update(schema.scenes)
        .set({
          heading: rewritten.heading,
          narrationVi: rewritten.narrationVi,
          narrationJa: rewritten.narrationJa,
          visual: rewritten.visual,
          imagePrompt: rewritten.imagePrompt,
          videoPrompt: rewritten.videoPrompt,
          camera: rewritten.camera,
          durationSec: estimateDuration(rewritten.narrationVi, rewritten.narrationJa, project.voiceLang),
          updatedAt: new Date(),
        })
        .where(eq(schema.scenes.id, args.id));
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  generateSceneImage: defineAction({
    description: "Generates and stores an AI image for one scene using the locked character and style.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const project = await loadProject(ctx, scene.projectId);
      if (!(scene.imagePrompt.trim() || scene.visual.trim() || scene.narrationVi.trim())) {
        throw new Error("Cảnh này chưa có mô tả hình ảnh hoặc prompt ảnh.");
      }
      const generated = await ctx.tool.generate_media(sceneImagePrompt(project, scene), { orientation: orientationFor(project.aspect) });
      const oldKey = scene.imageBlobKey;
      const oldMotion = parseMotionFrames(scene.motionFrames);
      const oldVideoKey = scene.videoBlobKey;
      await db
        .update(schema.scenes)
        .set({ imageBlobKey: generated.blobKey, imageUrl: generated.url, motionFrames: "[]", ...clearedClip, updatedAt: new Date() })
        .where(eq(schema.scenes.id, args.id));
      if (oldKey !== generated.blobKey) await deleteBlobIfUnused(ctx, oldKey, args.id);
      await deleteMotionBlobs(ctx, oldMotion, args.id);
      await deleteBlobIfUnused(ctx, oldVideoKey, args.id);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  generateSceneMotion: defineAction({
    description: "Generates two extra keyframe poses as a still-image crossfade fallback for scenes without a real motion clip; this is image switching, not true character animation.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const project = await loadProject(ctx, scene.projectId);
      if (!(scene.imagePrompt.trim() || scene.visual.trim() || scene.narrationVi.trim())) {
        throw new Error("Cảnh này chưa có mô tả hình ảnh hoặc prompt ảnh.");
      }
      const orientation = orientationFor(project.aspect);
      // Base still first when the scene has no image yet, so motion always has a start pose.
      if (!scene.imageUrl) {
        const base = await ctx.tool.generate_media(sceneImagePrompt(project, scene), { orientation });
        await db
          .update(schema.scenes)
          .set({ imageBlobKey: base.blobKey, imageUrl: base.url, updatedAt: new Date() })
          .where(eq(schema.scenes.id, args.id));
        scene.imageBlobKey = base.blobKey;
        scene.imageUrl = base.url;
      }
      const sameFrame =
        "KEYFRAME of an animated sequence: keep the EXACT same character(s), same face, same outfit and colors, same background/location, same camera framing and distance as the starting frame of this scene. Only the body pose changes: arms, legs, head and facial expression must be in a clearly different position so the character visibly moves when frames are played in sequence. Do not change the scenery, do not add or remove characters or props.";
      const mid = await ctx.tool.generate_media(
        sceneImagePrompt(
          project,
          scene,
          `${sameFrame} This is the MIDDLE keyframe: the character is caught mid-action, halfway through the movement described above, limbs clearly displaced from a resting pose, dynamic expressive body language.`,
        ),
        { orientation },
      );
      const end = await ctx.tool.generate_media(
        sceneImagePrompt(
          project,
          scene,
          `${sameFrame} This is the FINAL keyframe: the character has just completed the movement described above and shows the resulting pose and emotional reaction, clearly different from both the start and the middle of the action.`,
        ),
        { orientation },
      );
      const oldMotion = parseMotionFrames(scene.motionFrames);
      const frames = [
        { blobKey: mid.blobKey, url: mid.url },
        { blobKey: end.blobKey, url: end.url },
      ];
      await db
        .update(schema.scenes)
        .set({ motionFrames: JSON.stringify(frames), updatedAt: new Date() })
        .where(eq(schema.scenes.id, args.id));
      await deleteMotionBlobs(ctx, oldMotion, args.id);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  requestSceneClip: defineAction({
    description:
      "Enqueues real character-motion clip generation for one scene on the server-side queue: a background Muse agent animates the scene image with the video tool and saves the clip back through saveSceneClip. Scenes generate one at a time per project; the client does not need to stay open. Returns started=true when the scene was accepted (generating now or queued), queued=true when it is waiting behind another scene.",
    request: z.object({
      id: z.number().int().positive(),
      // The scene image the client currently displays (downscaled client-side
      // to keep phone memory low), staged to a file the generation agent can
      // use as image-to-video reference. Optional: without it the clip is
      // generated from the prompt + character bible.
      imageBase64: z.string().max(4_000_000).default(""),
      imageMimeType: z.string().max(100).default(""),
    }),
    response: z.object({ project: projectResponse, started: z.boolean(), queued: z.boolean() }),
    privileged: [Privileged.stageClipReference],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      if (!(scene.videoPrompt.trim() || scene.visual.trim() || scene.narrationVi.trim())) {
        throw new Error("Cảnh này chưa có mô tả hình ảnh hoặc prompt video để tạo clip chuyển động.");
      }
      if (scene.videoStatus === "pending") {
        const activeAgeMs = scene.videoRequestedAt ? Date.now() - scene.videoRequestedAt.getTime() : null;
        if (activeAgeMs === null || activeAgeMs < CLIP_ACTIVE_STALE_MS) {
          // Already queued or generating; never enqueue twice.
          return { project: await loadProject(ctx, scene.projectId), started: false, queued: activeAgeMs === null };
        }
        // Stale active request: fall through and re-enqueue with a new token.
      }
      let referencePath = "";
      if (args.imageBase64) {
        const ext = args.imageMimeType === "image/png" ? "png" : args.imageMimeType === "image/webp" ? "webp" : "jpg";
        try {
          const staged = await ctx.executePrivileged(Privileged.stageClipReference, {
            slug: ctx.slug,
            sceneId: scene.id,
            ext,
            dataBase64: args.imageBase64,
          });
          referencePath = staged.path;
        } catch {
          // Staging is best-effort: fall back to prompt-only generation with
          // the locked character bible rather than failing the whole request.
          referencePath = "";
        }
      }
      const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      await db
        .update(schema.scenes)
        .set({
          videoStatus: "pending",
          videoError: "",
          videoRequestToken: token,
          videoRequestedAt: null,
          videoReferencePath: referencePath,
          updatedAt: new Date(),
        })
        .where(eq(schema.scenes.id, args.id));
      await startNextQueuedClip(ctx, scene.projectId);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      const project = await loadProject(ctx, scene.projectId);
      const updated = project.scenes.find((s) => s.id === args.id);
      return {
        project,
        started: updated?.videoStatus === "pending",
        queued: Boolean(updated?.videoQueued),
      };
    },
  }),

  saveSceneClip: defineAction({
    description:
      "Saves a generated real-motion clip onto a scene. Called by the background clip-generation task with the clip file; the request token must match the pending request.",
    request: z.object({
      id: z.number().int().positive(),
      token: z.string().min(1).max(120),
      videoBase64: z.string().min(1).max(48_000_000),
      mimeType: z.string().max(100).default("video/mp4"),
    }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      if (scene.videoRequestToken !== args.token) {
        // A newer request superseded this task, or the clip was already
        // saved. Never overwrite with a stale clip.
        if (scene.videoStatus === "ready" && scene.videoUrl) return { project: await loadProject(ctx, scene.projectId) };
        throw new Error("Yêu cầu tạo clip này đã bị thay bằng yêu cầu mới hơn; clip không được lưu.");
      }
      const bytes = decodeBase64(args.videoBase64);
      if (bytes.length < 50_000) throw new Error("File clip quá nhỏ, có vẻ không phải video thật; clip không được lưu.");
      const mimeType = ["video/mp4", "video/webm", "video/quicktime"].includes(args.mimeType) ? args.mimeType : "video/mp4";
      const ext = mimeType === "video/webm" ? "webm" : "mp4";
      const key = `scene-clips/${scene.projectId}/${scene.id}-${Date.now()}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: mimeType });
      const url = await ctx.blobs.getUrl(key);
      const oldVideoKey = scene.videoBlobKey;
      await db
        .update(schema.scenes)
        .set({
          videoBlobKey: key,
          videoUrl: url,
          videoStatus: "ready",
          videoError: "",
          videoRequestToken: "",
          videoRequestedAt: null,
          videoReferencePath: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.scenes.id, args.id));
      if (oldVideoKey !== key) await deleteBlobIfUnused(ctx, oldVideoKey, args.id);
      // Advance the server-side queue: start the next queued scene's clip
      // without the phone needing to be open.
      await startNextQueuedClip(ctx, scene.projectId).catch(() => undefined);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  failSceneClip: defineAction({
    description:
      "Marks a scene's pending real-motion clip request as failed with a user-readable reason. Called by the background clip-generation task when it cannot produce a usable clip.",
    request: z.object({
      id: z.number().int().positive(),
      token: z.string().min(1).max(120),
      error: z.string().trim().min(1).max(500),
    }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      // Only the current pending request may fail the scene; a stale task
      // must not clobber a ready clip or a newer request.
      if (scene.videoRequestToken === args.token && scene.videoStatus === "pending") {
        await db
          .update(schema.scenes)
          .set({
            videoStatus: "failed",
            videoError: args.error,
            videoRequestToken: "",
            videoRequestedAt: null,
            videoReferencePath: "",
            updatedAt: new Date(),
          })
          .where(eq(schema.scenes.id, args.id));
        if (/hạn mức|quota|rate limit/i.test(args.error)) {
          // Quota is exhausted: every queued scene would fail the same way.
          // Fail the whole queue with the same reason instead of spawning a
          // doomed task per scene.
          await failQueuedClips(ctx, scene.projectId, args.error).catch(() => undefined);
        } else {
          await startNextQueuedClip(ctx, scene.projectId).catch(() => undefined);
        }
        await touchProject(ctx, scene.projectId);
        ctx.invalidateQueries();
      }
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  previewMuseVoice: defineAction({
    description: "Synthesizes (once, then reuses) a short sample so the user can hear one of the 10 Muse voices.",
    request: z.object({ voiceId: z.string().min(1).max(120) }),
    response: z.object({ url: z.string(), voiceId: z.string() }),
    privileged: [Privileged.synthesizeSpeech],
    async handler(ctx, args) {
      const language = MUSE_VOICE_LANG[args.voiceId];
      if (!language) throw new Error("Giọng này không thuộc danh sách 10 giọng Muse của app.");
      const key = `voice-samples/${args.voiceId.replace(/[^a-zA-Z0-9_-]/g, "_")}.mp3`;
      const existing = await ctx.blobs.head(key).catch(() => null);
      if (!existing) {
        const spoken = await ctx.executePrivileged(Privileged.synthesizeSpeech, {
          text: VOICE_SAMPLE_TEXT[language],
          voiceId: args.voiceId,
          language,
          speed: 100,
        });
        const binary = atob(spoken.dataBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        await ctx.blobs.put(key, bytes, { contentType: "audio/mpeg" });
      }
      return { url: await ctx.blobs.getUrl(key), voiceId: args.voiceId };
    },
  }),

  synthesizeSceneVoice: defineAction({
    description: "Records the scene narration with the project's chosen Muse voice, stores the MP3, and fits the scene duration to the real audio.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    privileged: [Privileged.synthesizeSpeech],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const project = await loadProject(ctx, scene.projectId);
      const language = project.voiceLang === "ja-JP" ? "ja" : "vi";
      const text = (language === "ja" ? scene.narrationJa : scene.narrationVi).trim();
      if (!text) {
        throw new Error(language === "ja" ? "Cảnh này chưa có lời kể tiếng Nhật để thu giọng." : "Cảnh này chưa có lời kể tiếng Việt để thu giọng.");
      }
      const voiceId =
        project.museVoiceId && MUSE_VOICE_LANG[project.museVoiceId] === language ? project.museVoiceId : DEFAULT_MUSE_VOICE[language];
      const speed = Math.min(140, Math.max(60, Math.round(project.voiceRate * 100)));
      const spoken = await ctx.executePrivileged(Privileged.synthesizeSpeech, { text, voiceId, language, speed });
      const binary = atob(spoken.dataBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const key = `scene-audio/${scene.projectId}/${scene.id}-${Date.now()}.mp3`;
      await ctx.blobs.put(key, bytes, { contentType: "audio/mpeg" });
      const url = await ctx.blobs.getUrl(key);
      const oldKey = scene.audioBlobKey;
      await db
        .update(schema.scenes)
        .set({
          audioBlobKey: key,
          audioUrl: url,
          audioVoiceId: voiceId,
          audioText: text,
          // Fit the scene to the real voice track plus a short breath.
          durationSec: Math.min(60, Math.max(1.5, Math.round((spoken.durationSeconds + 0.4) * 10) / 10)),
          updatedAt: new Date(),
        })
        .where(eq(schema.scenes.id, args.id));
      if (oldKey !== key) await deleteBlobIfUnused(ctx, oldKey, args.id);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  uploadSceneImage: defineAction({
    description: "Stores a user-uploaded image on one scene.",
    request: z.object({
      id: z.number().int().positive(),
      dataBase64: z.string().min(1).max(16_000_000),
      mimeType: z.string().max(100),
      fileName: z.string().max(240).default("image"),
    }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(args.mimeType)) {
        throw new Error("Chỉ nhận ảnh PNG, JPG, WEBP hoặc GIF.");
      }
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const binary = atob(args.dataBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const ext = args.mimeType === "image/jpeg" ? "jpg" : args.mimeType.split("/")[1] ?? "png";
      const key = `scene-images/${scene.projectId}/${scene.id}-${Date.now()}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const url = await ctx.blobs.getUrl(key);
      const oldKey = scene.imageBlobKey;
      const oldMotion = parseMotionFrames(scene.motionFrames);
      const oldVideoKey = scene.videoBlobKey;
      await db
        .update(schema.scenes)
        .set({ imageBlobKey: key, imageUrl: url, motionFrames: "[]", ...clearedClip, updatedAt: new Date() })
        .where(eq(schema.scenes.id, args.id));
      if (oldKey !== key) await deleteBlobIfUnused(ctx, oldKey, args.id);
      await deleteMotionBlobs(ctx, oldMotion, args.id);
      await deleteBlobIfUnused(ctx, oldVideoKey, args.id);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  clearSceneImage: defineAction({
    description: "Removes the image from one scene.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [scene] = await db.select().from(schema.scenes).where(eq(schema.scenes.id, args.id)).limit(1);
      if (!scene) throw new Error("Không tìm thấy cảnh này nữa.");
      const oldMotion = parseMotionFrames(scene.motionFrames);
      const oldVideoKey = scene.videoBlobKey;
      await db
        .update(schema.scenes)
        .set({ imageBlobKey: null, imageUrl: null, motionFrames: "[]", ...clearedClip, updatedAt: new Date() })
        .where(eq(schema.scenes.id, args.id));
      await deleteBlobIfUnused(ctx, scene.imageBlobKey, args.id);
      await deleteMotionBlobs(ctx, oldMotion, args.id);
      await deleteBlobIfUnused(ctx, oldVideoKey, args.id);
      await touchProject(ctx, scene.projectId);
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, scene.projectId) };
    },
  }),

  generateCaption: defineAction({
    description: "Uses AI to write a posting caption and hashtags for a project.",
    request: z.object({ id: z.number().int().positive(), platform: z.string().trim().min(1).max(80) }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      const project = await loadProject(ctx, args.id);
      const script = project.scenes.map((s) => s.narrationVi).join(" ");
      const result = await ctx.inference.complete(
        `Viết caption đăng ${args.platform} cho video kể chuyện "${project.title}". Ý tưởng: ${project.idea}. Nội dung: ${script}\nCaption tiếng Việt ngắn, mở đầu bằng hook, không tiết lộ hết kết thúc, kết bằng một câu hỏi gợi bình luận. Hashtag gồm 5-8 thẻ liên quan, không spam.`,
        {
          schema: z.object({ caption: z.string().min(1).max(1200), hashtags: z.string().min(1).max(500) }),
          timeout_secs: 120,
        },
      );
      const db = ctx.db<typeof schema>();
      await db.update(schema.projects).set({ caption: result.caption, hashtags: result.hashtags, updatedAt: new Date() }).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, args.id) };
    },
  }),

  importProject: defineAction({
    description: "Imports a project from this app's exported JSON text.",
    request: z.object({ jsonText: z.string().trim().min(2).max(2_000_000) }),
    response: z.object({ project: projectResponse }),
    async handler(ctx, args) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(args.jsonText);
      } catch {
        throw new Error("File JSON không đọc được.");
      }
      const importSchema = z.object({
        title: z.string().max(160).default("Dự án nhập vào"),
        idea: z.string().max(4000).default(""),
        genre: z.string().max(120).default("Kể chuyện đời sống"),
        tone: z.string().max(160).default("Ấm áp, dễ hiểu"),
        audience: z.string().max(200).default("Khán giả TikTok / YouTube Shorts"),
        languageMode: languageMode.default("bilingual"),
        aspect: aspect.default("9:16"),
        visualStyle: z.string().max(120).default("Người que 2D"),
        characterBible: z.string().max(2000).default(""),
        voiceLang: voiceLang.default("vi-VN"),
        voiceName: z.string().max(200).default(""),
        museVoiceId: z.string().max(120).default(""),
        voiceRate: z.number().min(0.6).max(1.6).default(1),
        voicePitch: z.number().min(0.5).max(1.8).default(1),
        subtitleMode: subtitleMode.default("bilingual"),
        caption: z.string().max(2000).default(""),
        hashtags: z.string().max(800).default(""),
        scenes: z
          .array(
            z.object({
              heading: z.string().max(160).default(""),
              narrationVi: z.string().max(1500).default(""),
              narrationJa: z.string().max(1500).default(""),
              visual: z.string().max(1500).default(""),
              imagePrompt: z.string().max(3000).default(""),
              videoPrompt: z.string().max(3000).default(""),
              camera: z.string().max(200).default("Zoom chậm vào nhân vật"),
              durationSec: z.number().min(1).max(60).default(5),
            }),
          )
          .max(100)
          .default([]),
      });
      const data = importSchema.safeParse(parsed);
      if (!data.success) throw new Error("JSON không đúng định dạng dự án của app này.");
      const db = ctx.db<typeof schema>();
      const [project] = await db
        .insert(schema.projects)
        .values({
          title: data.data.title || "Dự án nhập vào",
          idea: data.data.idea || data.data.title || "Dự án nhập vào",
          genre: data.data.genre,
          tone: data.data.tone,
          audience: data.data.audience,
          languageMode: data.data.languageMode,
          aspect: data.data.aspect,
          visualStyle: data.data.visualStyle,
          characterBible: data.data.characterBible,
          voiceLang: data.data.voiceLang,
          voiceName: data.data.voiceName,
          museVoiceId: data.data.museVoiceId,
          voiceRate: data.data.voiceRate,
          voicePitch: data.data.voicePitch,
          subtitleMode: data.data.subtitleMode,
          caption: data.data.caption,
          hashtags: data.data.hashtags,
        })
        .returning();
      if (!project) throw new Error("Không nhập được dự án.");
      const scenesToInsert = data.data.scenes.length ? data.data.scenes : [{ heading: "Cảnh 1", narrationVi: "", narrationJa: "", visual: "", imagePrompt: "", videoPrompt: "", camera: "Zoom chậm vào nhân vật", durationSec: 5 }];
      for (const [index, scene] of scenesToInsert.entries()) {
        await db.insert(schema.scenes).values({ projectId: project.id, position: index + 1, ...scene });
      }
      ctx.invalidateQueries();
      return { project: await loadProject(ctx, project.id) };
    },
  }),
} satisfies ActionsModule;
