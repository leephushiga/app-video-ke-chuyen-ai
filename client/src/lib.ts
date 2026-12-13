import type { ApiResponse } from "./api";
import type { api } from "./api";

export type Project = ApiResponse<typeof api, "listProjects">["projects"][number];
export type Scene = Project["scenes"][number];

/**
 * FALLBACK ONLY: which still keyframe to show at a scene progress (0..1),
 * ping-ponging start -> mid -> end -> mid with a crossfade. This is image
 * switching, not real character motion — scenes with a generated clip
 * (sceneClipReady) play the clip instead, and the UI labels this fallback
 * honestly as "chuyển ảnh".
 */
export function motionFrameAt(progress: number, frameCount: number): { index: number; next: number; alpha: number } {
  if (frameCount <= 1) return { index: 0, next: 0, alpha: 0 };
  const sequence: number[] = [];
  for (let i = 0; i < frameCount; i += 1) sequence.push(i);
  for (let i = frameCount - 2; i >= 1; i -= 1) sequence.push(i);
  const clamped = Math.min(0.9999, Math.max(0, progress));
  const pos = clamped * sequence.length;
  const seg = Math.min(sequence.length - 1, Math.floor(pos));
  const segProgress = pos - seg;
  const index = sequence[seg] ?? 0;
  const next = sequence[Math.min(sequence.length - 1, seg + 1)] ?? index;
  const t = Math.min(1, Math.max(0, (segProgress - 0.55) / 0.45));
  const alpha = next === index ? 0 : t * t * (3 - 2 * t);
  return { index, next, alpha };
}

/** True when the scene has a real generated motion clip ready to play. */
export function sceneClipReady(scene: Scene): boolean {
  return Boolean(scene.videoUrl) && scene.videoStatus === "ready";
}

export function sceneFrameUrls(scene: Scene): string[] {
  const urls = scene.imageUrl ? [scene.imageUrl] : [];
  for (const frame of scene.motionFrames) urls.push(frame.url);
  return urls;
}

export type MuseVoice = {
  id: string;
  name: string;
  lang: "vi" | "ja";
  gender: "Nữ" | "Nam";
  description: string;
};

/** The 10 Muse voices in the app: 5 Vietnamese + 5 Japanese. */
export const MUSE_VOICES: MuseVoice[] = [
  { id: "avocado_v2:vd3_vd2_r8_rep5k_3492_v068_28k_g5k", name: "Glad Kite", lang: "vi", gender: "Nữ", description: "Nữ Việt, điềm đạm, giọng trung — hợp kể chuyện ấm áp" },
  { id: "avocado_v2:vd2_smoky_teacup", name: "Questioning Satchel", lang: "vi", gender: "Nam", description: "Nam Việt, tò mò, giọng trung — hợp chuyện khám phá" },
  { id: "avocado_v2:vd2_r8_rep5k_3491_v068_28k_g5k", name: "Kindhearted Jetty", lang: "vi", gender: "Nam", description: "Nam Việt, tự tin, giọng cao sáng" },
  { id: "avocado_v2:vd2_r8_rep5k_3497_v068_28k_g5k", name: "Tenacious Mooring", lang: "vi", gender: "Nam", description: "Nam Việt, kiên định, chắc chắn" },
  { id: "avocado_v2:vd2_r8_rep5k_3494_v068_28k_g5k", name: "Zealous Harbor", lang: "vi", gender: "Nam", description: "Nam Việt, vang và mạnh — hợp cao trào, kịch tính" },
  { id: "avocado_v2:MAI_01_ja_jp_0d7c0b58", name: "Affirming Bookmark", lang: "ja", gender: "Nữ", description: "Nữ Nhật, ấm áp thân thiện — hợp học tiếng Nhật" },
  { id: "avocado_v2:vdc_6534_ja_jp_4a86a6a2", name: "Peaceful Futon", lang: "ja", gender: "Nữ", description: "Nữ Nhật, trầm ấm — hợp truyện đêm, thần thoại" },
  { id: "avocado_v2:vd3_vd2_r8_rep1k_a134_v068_28k_g5k", name: "Contented Charm", lang: "ja", gender: "Nữ", description: "Nữ Nhật, nhẹ nhàng, trong trẻo" },
  { id: "avocado_v2:vd2_r82_rep5k_2191_v068_28k_g5k", name: "Attentive Riverstone", lang: "ja", gender: "Nam", description: "Nam Nhật, trầm mượt — hợp tài liệu, lịch sử" },
  { id: "avocado_v2:vdc_12430_ja_jp_ecf34062", name: "Kindly Bookend", lang: "ja", gender: "Nam", description: "Nam Nhật, thân thiện, dễ nghe" },
];

export function museVoiceById(id: string): MuseVoice | undefined {
  return MUSE_VOICES.find((voice) => voice.id === id);
}

export function defaultMuseVoice(lang: "vi" | "ja"): MuseVoice {
  return MUSE_VOICES.find((voice) => voice.lang === lang) ?? MUSE_VOICES[0]!;
}

/** True when the scene has a Muse voice track matching its current narration. */
export function sceneVoiceReady(project: Project, scene: Scene): boolean {
  if (!scene.audioUrl) return false;
  const text = (project.voiceLang === "ja-JP" ? scene.narrationJa : scene.narrationVi).trim();
  return Boolean(text) && scene.audioText.trim() === text;
}

export function slugify(text: string) {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "video-ke-chuyen"
  );
}

export function fmtClock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function srtTime(seconds: number) {
  const ms = Math.round((seconds % 1) * 1000);
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function buildSrt(project: Project, mode: "bilingual" | "vi" | "ja") {
  let cursor = 0;
  const blocks: string[] = [];
  project.scenes.forEach((scene, index) => {
    const start = cursor;
    const end = cursor + Math.max(1, scene.durationSec);
    cursor = end;
    const lines =
      mode === "vi"
        ? [scene.narrationVi]
        : mode === "ja"
          ? [scene.narrationJa]
          : [scene.narrationVi, scene.narrationJa];
    const text = lines.map((l) => l.trim()).filter(Boolean).join("\n");
    if (text) blocks.push(`${blocks.length + 1}\n${srtTime(start)} --> ${srtTime(end)}\n${text}`);
    void index;
  });
  return `${blocks.join("\n\n")}\n`;
}

export function scriptText(project: Project) {
  const lines = [
    project.title,
    "",
    `Ý tưởng: ${project.idea}`,
    `Thể loại: ${project.genre} · Giọng điệu: ${project.tone} · Khung hình: ${project.aspect} · Phong cách: ${project.visualStyle}`,
    "",
    "HỒ SƠ NHÂN VẬT KHÓA",
    project.characterBible || "(chưa có)",
    "",
  ];
  let cursor = 0;
  for (const scene of project.scenes) {
    lines.push(
      `CẢNH ${scene.position} — ${scene.heading} (${fmtClock(cursor)}–${fmtClock(cursor + scene.durationSec)})`,
      `Lời kể VI: ${scene.narrationVi}`,
      `Lời kể JA: ${scene.narrationJa}`,
      `Hình ảnh: ${scene.visual}`,
      `Máy quay: ${scene.camera}`,
      `Prompt ảnh: ${scene.imagePrompt}`,
      `Prompt video: ${scene.videoPrompt}`,
      "",
    );
    cursor += scene.durationSec;
  }
  if (project.caption) lines.push("CAPTION", project.caption, project.hashtags, "");
  return lines.join("\n");
}

export function storyboardCsv(project: Project) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [
    ["scene", "heading", "duration_sec", "narration_vi", "narration_ja", "visual", "camera", "image_prompt", "video_prompt"].join(","),
    ...project.scenes.map((s) =>
      [s.position, s.heading, s.durationSec, s.narrationVi, s.narrationJa, s.visual, s.camera, s.imagePrompt, s.videoPrompt].map(esc).join(","),
    ),
  ];
  return `\uFEFF${rows.join("\n")}\n`;
}

export function promptPack(project: Project) {
  return {
    project: project.title,
    aspect: project.aspect,
    visualStyle: project.visualStyle,
    characterBible: project.characterBible,
    scenes: project.scenes.map((s) => ({
      scene: s.position,
      heading: s.heading,
      durationSec: s.durationSec,
      narrationVi: s.narrationVi,
      narrationJa: s.narrationJa,
      imagePrompt: s.imagePrompt,
      videoPrompt: s.videoPrompt,
      camera: s.camera,
    })),
  };
}

export function projectJson(project: Project) {
  const { id, createdAt, updatedAt, scenes, ...rest } = project;
  void id;
  void createdAt;
  void updatedAt;
  return JSON.stringify(
    {
      ...rest,
      scenes: scenes.map(
        ({ id: sceneId, projectId, imageBlobKey, imageUrl, motionFrames, videoBlobKey, videoUrl, videoStatus, videoError, audioBlobKey, audioUrl, audioVoiceId, audioText, ...scene }) => {
        void sceneId;
        void projectId;
        void imageBlobKey;
        void imageUrl;
        void motionFrames;
        void videoBlobKey;
        void videoUrl;
        void videoStatus;
        void videoError;
        void audioBlobKey;
        void audioUrl;
        void audioVoiceId;
        void audioText;
        return scene;
        },
      ),
    },
    null,
    2,
  );
}

function isAppleTouchDevice() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Save a file: on iPhone/iPad the share sheet is the reliable path (anchor downloads are often blocked inside app webviews). */
export async function shareOrDownloadFile(blob: Blob, fileName: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], fileName, { type: blob.type || "application/octet-stream" });
  if (isAppleTouchDevice() && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // fall through to anchor download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}

export function downloadBlob(blob: Blob, fileName: string) {
  void shareOrDownloadFile(blob, fileName);
}

export function downloadText(text: string, fileName: string, type = "text/plain;charset=utf-8") {
  downloadBlob(new Blob([text], { type }), fileName);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

// --- Minimal stored-ZIP writer (no compression) for the CapCut package ---
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { name: string; data: Uint8Array };

export function makeZip(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const chunks: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((Math.floor(now.getSeconds() / 2)) & 31);
  const dosDate = (((Math.max(0, now.getFullYear() - 1980)) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, entry.data);

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, entry.data.length, true);
    cen.setUint32(24, entry.data.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + entry.data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + (part as Uint8Array).length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}

export async function buildCapcutPackage(project: Project): Promise<Blob> {
  const encoder = new TextEncoder();
  const slug = slugify(project.title);
  const entries: ZipEntry[] = [
    {
      name: "00-DOC-TRUOC-CapCut.txt",
      data: encoder.encode(
        [
          `GÓI DỰNG CAPCUT — ${project.title}`,
          "",
          "1. Tạo dự án CapCut đúng tỉ lệ " + project.aspect + ".",
          "2. Ưu tiên thư mục clips/: đó là clip chuyển động nhân vật thật của từng cảnh (nếu đã tạo trong app), xếp theo số thứ tự và cắt/đặt thời lượng theo storyboard.csv. Cảnh nào chưa có clip thì dùng ảnh trong images/ thay thế.",
          "3. Nhập phu-de-song-ngu.srt (Việt trên, Nhật dưới) hoặc bản một ngôn ngữ tùy ý; chỉnh font/vị trí trong CapCut.",
          "4. Thư mục audio/ là giọng đọc Muse từng cảnh (nếu đã thu trong app): xếp mỗi file khớp cảnh của nó; chưa có thì thu theo kịch-ban.txt hoặc dùng text-to-speech của CapCut.",
          "5. Ảnh scene-XX-frame-2/3 chỉ là khung ảnh tĩnh giữa/cuối hành động để chuyển ảnh dự phòng khi cảnh chưa có clip thật — đó không phải chuyển động nhân vật thật. Muốn nhân vật cử động thật, tạo clip trong app (nút Tạo clip chuyển động thật) hoặc dùng prompt video ở mục 6.",
          "6. Prompt ảnh/video trong prompts.json dùng để tạo thêm clip chuyển động thật ở công cụ AI video rồi thay vào đúng cảnh.",
          "",
          "Caption gợi ý:",
          project.caption,
          project.hashtags,
        ].join("\n"),
      ),
    },
    { name: "kich-ban.txt", data: encoder.encode(scriptText(project)) },
    { name: "phu-de-song-ngu.srt", data: encoder.encode(buildSrt(project, "bilingual")) },
    { name: "phu-de-tieng-viet.srt", data: encoder.encode(buildSrt(project, "vi")) },
    { name: "phu-de-tieng-nhat.srt", data: encoder.encode(buildSrt(project, "ja")) },
    { name: "storyboard.csv", data: encoder.encode(storyboardCsv(project)) },
    { name: "prompts.json", data: encoder.encode(JSON.stringify(promptPack(project), null, 2)) },
    { name: `${slug}-project.json`, data: encoder.encode(projectJson(project)) },
  ];
  for (const scene of project.scenes) {
    const frameUrls = sceneFrameUrls(scene);
    for (const [frameIndex, frameUrl] of frameUrls.entries()) {
      try {
        const res = await fetch(frameUrl);
        if (!res.ok) continue;
        const buf = new Uint8Array(await res.arrayBuffer());
        const type = res.headers.get("content-type") ?? "";
        const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg";
        const suffix = frameIndex === 0 ? "" : `-frame-${frameIndex + 1}`;
        entries.push({ name: `images/scene-${String(scene.position).padStart(2, "0")}${suffix}.${ext}`, data: buf });
      } catch {
        // Skip an image that cannot be fetched; the script/prompts still ship.
      }
    }
  }
  for (const scene of project.scenes) {
    if (!sceneClipReady(scene) || !scene.videoUrl) continue;
    try {
      const res = await fetch(scene.videoUrl);
      if (!res.ok) continue;
      const type = res.headers.get("content-type") ?? "";
      const ext = type.includes("webm") ? "webm" : "mp4";
      entries.push({ name: `clips/scene-${String(scene.position).padStart(2, "0")}.${ext}`, data: new Uint8Array(await res.arrayBuffer()) });
    } catch {
      // Skip a clip that cannot be fetched; images/prompts still ship.
    }
  }
  for (const scene of project.scenes) {
    if (!scene.audioUrl) continue;
    try {
      const res = await fetch(scene.audioUrl);
      if (!res.ok) continue;
      entries.push({ name: `audio/scene-${String(scene.position).padStart(2, "0")}.mp3`, data: new Uint8Array(await res.arrayBuffer()) });
    } catch {
      // Skip audio that cannot be fetched; script/SRT still ship.
    }
  }
  return makeZip(entries);
}

// --- Gentle generated background music (WebAudio, no external files) ---
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const PATTERN = [0, 2, 4, 7, 4, 2, 5, 4, 0, 2, 4, 7, 6, 4, 2, 1];

export function scheduleMusic(
  ctx: AudioContext,
  destination: AudioNode,
  durationSec: number,
  volume = 0.1,
): () => void {
  const master = ctx.createGain();
  master.gain.value = volume;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1600;
  master.connect(filter);
  filter.connect(destination);
  const start = ctx.currentTime + 0.05;
  const step = 0.55;
  const notes = Math.ceil(durationSec / step) + 2;
  const oscillators: OscillatorNode[] = [];
  for (let i = 0; i < notes; i += 1) {
    const freq = SCALE[PATTERN[i % PATTERN.length] ?? 0] ?? 261.63;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t = start + i * step;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(i % 4 === 0 ? 0.55 : 0.34, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + step * 1.7);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + step * 1.8);
    oscillators.push(osc);
    if (i % 8 === 0) {
      const bass = ctx.createOscillator();
      bass.type = "sine";
      bass.frequency.value = freq / 2;
      const bassGain = ctx.createGain();
      bassGain.gain.setValueAtTime(0, t);
      bassGain.gain.linearRampToValueAtTime(0.4, t + 0.08);
      bassGain.gain.exponentialRampToValueAtTime(0.001, t + step * 7);
      bass.connect(bassGain);
      bassGain.connect(master);
      bass.start(t);
      bass.stop(t + step * 7.2);
      oscillators.push(bass);
    }
  }
  return () => {
    for (const osc of oscillators) {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    }
    master.disconnect();
  };
}
