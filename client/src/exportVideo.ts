import { motionFrameAt, sceneClipReady, scheduleMusic, sceneFrameUrls, type Project, type Scene } from "./lib";

export type ExportOptions = {
  burnSubtitles: boolean;
  music: boolean;
  onProgress: (ratio: number, label: string) => void;
  isCancelled: () => boolean;
};

function dims(aspect: Project["aspect"]) {
  if (aspect === "16:9") return { w: 1280, h: 720 };
  if (aspect === "1:1") return { w: 960, h: 960 };
  return { w: 720, h: 1280 };
}

function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  // Japanese text has no spaces: hard-wrap long lines by character.
  const out: string[] = [];
  for (const l of lines) {
    if (ctx.measureText(l).width <= maxWidth) {
      out.push(l);
      continue;
    }
    let cur = "";
    for (const ch of l) {
      if (ctx.measureText(cur + ch).width > maxWidth && cur) {
        out.push(cur);
        cur = ch;
      } else cur += ch;
    }
    if (cur) out.push(cur);
  }
  return out.slice(0, 4);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  sourceW: number,
  sourceH: number,
  w: number,
  h: number,
  progress: number,
  zoomAmount: number,
) {
  if (!sourceW || !sourceH) return;
  const scale = Math.max(w / sourceW, h / sourceH) * (1.03 + progress * zoomAmount);
  const dw = sourceW * scale;
  const dh = sourceH * scale;
  const dx = (w - dw) / 2 - progress * w * 0.01;
  const dy = (h - dh) / 2 - progress * h * 0.012;
  ctx.drawImage(source, dx, dy, dw, dh);
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number, progress: number, zoomAmount: number) {
  drawCover(ctx, img, img.naturalWidth, img.naturalHeight, w, h, progress, zoomAmount);
}

/**
 * Load a scene's real motion clip into a hidden muted video element the
 * export timeline can draw frame by frame. Resolves null when the clip
 * cannot load, so export falls back to the scene images.
 */
function loadClipVideo(scene: Scene): Promise<HTMLVideoElement | null> {
  const clipUrl = scene.videoUrl;
  if (!sceneClipReady(scene) || !clipUrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("aria-hidden", "true");
    video.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none;";
    let settled = false;
    const done = (value: HTMLVideoElement | null) => {
      if (settled) return;
      settled = true;
      if (!value) video.remove();
      resolve(value);
    };
    video.onloadeddata = () => done(video);
    video.onerror = () => done(null);
    window.setTimeout(() => done(video.readyState >= 2 ? video : null), 20_000);
    document.body.appendChild(video);
    video.src = clipUrl;
    video.load();
  });
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  project: Project,
  scene: Scene,
  frames: (HTMLImageElement | null)[],
  clipVideo: HTMLVideoElement | null,
  progress: number,
  overall: number,
  burnSubtitles: boolean,
) {
  const { w, h } = dims(project.aspect);
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#241a12");
  grad.addColorStop(1, "#120d09");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const usableFrames = frames.filter((f): f is HTMLImageElement => Boolean(f));
  if (clipVideo && clipVideo.readyState >= 2) {
    // Real generated motion clip: draw its actual frames, no camera zoom.
    drawCover(ctx, clipVideo, clipVideo.videoWidth, clipVideo.videoHeight, w, h, 0, 0);
  } else if (usableFrames.length) {
    // Fallback only: crossfade still keyframes (image switching), or Ken
    // Burns zoom on a single still. Neither is real character motion.
    const zoomAmount = usableFrames.length > 1 ? 0.035 : 0.1;
    const { index, next, alpha } = motionFrameAt(progress, usableFrames.length);
    const current = usableFrames[index] ?? usableFrames[0]!;
    drawCoverImage(ctx, current, w, h, progress, zoomAmount);
    const nextFrame = usableFrames[next];
    if (alpha > 0 && nextFrame && nextFrame !== current) {
      ctx.save();
      ctx.globalAlpha = alpha;
      drawCoverImage(ctx, nextFrame, w, h, progress, zoomAmount);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = "#f4ead9";
    ctx.textAlign = "center";
    ctx.font = `800 ${Math.round(w * 0.07)}px "Be Vietnam Pro", system-ui, sans-serif`;
    const lines = wrapText(ctx, scene.heading || `Cảnh ${scene.position}`, w * 0.8);
    lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.42 + i * w * 0.085));
    ctx.font = `500 ${Math.round(w * 0.032)}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.fillStyle = "#cbb894";
    ctx.fillText("Cảnh chưa có ảnh", w / 2, h * 0.42 + lines.length * w * 0.085 + w * 0.05);
  }

  // Bottom shade for subtitles
  const shade = ctx.createLinearGradient(0, h * 0.58, 0, h);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.82)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  // Scene chip
  ctx.textAlign = "left";
  ctx.font = `700 ${Math.round(w * 0.026)}px "Be Vietnam Pro", system-ui, sans-serif`;
  const chip = `CẢNH ${scene.position}/${project.scenes.length}`;
  const chipW = ctx.measureText(chip).width + w * 0.045;
  ctx.fillStyle = "rgba(12,9,7,0.72)";
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(w * 0.04, h * 0.035, chipW, w * 0.052, w * 0.026);
  else ctx.rect(w * 0.04, h * 0.035, chipW, w * 0.052);
  ctx.fill();
  ctx.fillStyle = "#f4ead9";
  ctx.fillText(chip, w * 0.04 + w * 0.022, h * 0.035 + w * 0.037);

  if (burnSubtitles && project.subtitleMode !== "none") {
    const viSize = Math.round(w * (project.aspect === "16:9" ? 0.034 : 0.042));
    const jaSize = Math.round(viSize * 0.82);
    const maxW = w * 0.88;
    const blocks: { lines: string[]; size: number; color: string; weight: number }[] = [];
    if (project.subtitleMode === "bilingual" || project.subtitleMode === "vi") {
      ctx.font = `800 ${viSize}px "Be Vietnam Pro", system-ui, sans-serif`;
      if (scene.narrationVi.trim()) blocks.push({ lines: wrapText(ctx, scene.narrationVi.trim(), maxW), size: viSize, color: "#ffffff", weight: 800 });
    }
    if (project.subtitleMode === "bilingual" || project.subtitleMode === "ja") {
      ctx.font = `600 ${jaSize}px "Be Vietnam Pro", system-ui, sans-serif`;
      if (scene.narrationJa.trim()) blocks.push({ lines: wrapText(ctx, scene.narrationJa.trim(), maxW), size: jaSize, color: "#ffd98a", weight: 600 });
    }
    const totalH = blocks.reduce((sum, b) => sum + b.lines.length * b.size * 1.28 + b.size * 0.35, 0);
    let y = h * 0.955 - totalH;
    ctx.textAlign = "center";
    for (const block of blocks) {
      ctx.font = `${block.weight} ${block.size}px "Be Vietnam Pro", system-ui, sans-serif`;
      for (const line of block.lines) {
        y += block.size * 1.28;
        ctx.lineWidth = Math.max(3, block.size * 0.16);
        ctx.strokeStyle = "rgba(0,0,0,0.9)";
        ctx.strokeText(line, w / 2, y);
        ctx.fillStyle = block.color;
        ctx.fillText(line, w / 2, y);
      }
      y += block.size * 0.35;
    }
  }

  // Progress bar
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(0, h - 6, w, 6);
  ctx.fillStyle = "#f0563a";
  ctx.fillRect(0, h - 6, w * Math.min(1, overall), 6);
}

export type ExportedVideo = { blob: Blob; extension: "mp4" | "webm"; mimeType: string };

export async function exportWebm(project: Project, options: ExportOptions): Promise<ExportedVideo> {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
    throw new Error("Thiết bị này không hỗ trợ dựng video trực tiếp trong app. Hãy tải gói CapCut ở tab Xuất bản để dựng tiếp nhé.");
  }
  const { w, h } = dims(project.aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không tạo được khung vẽ video.");
  const g: CanvasRenderingContext2D = ctx;

  options.onProgress(0, "Đang tải ảnh, clip chuyển động và giọng đọc các cảnh…");
  const images = await Promise.all(project.scenes.map((s) => Promise.all(sceneFrameUrls(s).map((url) => loadImage(url)))));
  const clipVideos = await Promise.all(project.scenes.map((s) => loadClipVideo(s)));
  const total = project.scenes.reduce((sum, s) => sum + Math.max(1, s.durationSec), 0);

  const stream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;
  let stopMusic: (() => void) | null = null;
  const voiceSources: AudioBufferSourceNode[] = [];
  const hasVoice = project.scenes.some((s) => s.audioUrl);
  if (options.music || hasVoice) {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) {
      audioCtx = new AudioCtor();
      await audioCtx.resume().catch(() => undefined);
      const dest = audioCtx.createMediaStreamDestination();
      for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);
      if (options.music) stopMusic = scheduleMusic(audioCtx, dest, total + 1, hasVoice ? 0.05 : 0.12);
      if (hasVoice) {
        // Decode each scene's Muse voice track and schedule it at the
        // scene's start time on the export timeline.
        let cursor = 0;
        const starts = project.scenes.map((s) => {
          const start = cursor;
          cursor += Math.max(1, s.durationSec);
          return start;
        });
        await Promise.all(
          project.scenes.map(async (scene, i) => {
            if (!scene.audioUrl || !audioCtx) return;
            try {
              const res = await fetch(scene.audioUrl);
              if (!res.ok) return;
              const buffer = await audioCtx.decodeAudioData(await res.arrayBuffer());
              const source = audioCtx.createBufferSource();
              source.buffer = buffer;
              const gain = audioCtx.createGain();
              gain.gain.value = 1;
              source.connect(gain);
              gain.connect(dest);
              voiceSources.push(source);
              (source as AudioBufferSourceNode & { __startAt?: number }).__startAt = starts[i] ?? 0;
            } catch {
              // A scene whose voice cannot decode exports silent for that scene.
            }
          }),
        );
      }
    }
  }

  // MP4 on Apple devices (WebM does not play/save on iPhone); WebM elsewhere,
  // where MP4 recording is newer and can silently produce empty files.
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.vendor.includes("Apple");
  const mp4Mimes = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4"];
  const webmMimes = ["video/webm;codecs=vp8,opus", "video/webm", "video/webm;codecs=vp9,opus"];
  const mime = [...(isApple ? mp4Mimes : webmMimes), ...(isApple ? webmMimes : mp4Mimes)].find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : undefined);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  // Draw first frame before starting so the recorder has content.
  const first = project.scenes[0];
  if (first) drawScene(ctx, project, first, images[0] ?? [], clipVideos[0] ?? null, 0, 0, options.burnSubtitles);
  recorder.start(250);
  if (audioCtx) {
    const startAt = audioCtx.currentTime + 0.05;
    for (const source of voiceSources) {
      const offset = (source as AudioBufferSourceNode & { __startAt?: number }).__startAt ?? 0;
      try {
        source.start(startAt + offset);
      } catch {
        // already started
      }
    }
  }

  // Frame-driven timeline: advance by drawn frames, not wall clock, so a
  // throttled/backgrounded tab still renders every scene instead of skipping.
  await new Promise<void>((resolve) => {
    let frame = 0;
    let activeIndex = -1;
    const timer = window.setInterval(tick, 33);
    function finish() {
      window.clearInterval(timer);
      for (const video of clipVideos) video?.pause();
      resolve();
    }
    function tick() {
      if (options.isCancelled()) {
        finish();
        return;
      }
      const elapsed = frame / 30;
      frame += 1;
      if (elapsed >= total) {
        finish();
        return;
      }
      let cursor = 0;
      let index = 0;
      for (let i = 0; i < project.scenes.length; i += 1) {
        const dur = Math.max(1, project.scenes[i]?.durationSec ?? 1);
        if (elapsed < cursor + dur) {
          index = i;
          break;
        }
        cursor += dur;
        index = i;
      }
      const scene = project.scenes[index];
      if (scene) {
        if (index !== activeIndex) {
          // Scene changed: restart its real-motion clip from the beginning
          // (it loops if the scene runs longer than the clip).
          if (activeIndex >= 0) clipVideos[activeIndex]?.pause();
          activeIndex = index;
          const video = clipVideos[index];
          if (video) {
            try {
              video.currentTime = 0;
            } catch {
              // not seekable yet; playback from current position is fine
            }
            void video.play().catch(() => undefined);
          }
        }
        const dur = Math.max(1, scene.durationSec);
        const progress = Math.min(1, Math.max(0, (elapsed - cursor) / dur));
        drawScene(g, project, scene, images[index] ?? [], clipVideos[index] ?? null, progress, elapsed / total, options.burnSubtitles);
        options.onProgress(elapsed / total, `Đang dựng cảnh ${scene.position}/${project.scenes.length}…`);
      }
    }
    tick();
  });

  if (recorder.state !== "inactive") recorder.requestData();
  recorder.stop();
  await stopped;
  stopMusic?.();
  for (const source of voiceSources) {
    try {
      source.stop();
    } catch {
      // already stopped
    }
  }
  if (audioCtx) await audioCtx.close().catch(() => undefined);
  for (const video of clipVideos) {
    video?.pause();
    video?.removeAttribute("src");
    video?.remove();
  }
  for (const track of stream.getTracks()) track.stop();
  if (options.isCancelled()) throw new Error("Đã hủy xuất video.");
  options.onProgress(1, "Hoàn tất");
  const mimeType = (mime ?? recorder.mimeType ?? "video/webm").split(";")[0] ?? "video/webm";
  const extension = mimeType.includes("mp4") ? "mp4" : "webm";
  const blob = new Blob(chunks, { type: mimeType });
  if (!blob.size) throw new Error("Dựng video xong nhưng file trống. Hãy thử xuất lại, hoặc tải gói CapCut ở tab Xuất bản.");
  return { blob, extension, mimeType };
}
