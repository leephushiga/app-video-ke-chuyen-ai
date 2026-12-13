import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
Captions,
Check,
ChevronDown,
ChevronUp,
Clapperboard,
Clock3,
Copy,
Download,
FileArchive,
FileJson,
FileText,
Film,
FolderOpen,
ImagePlus,
Languages,
Layers,
Lightbulb,
LoaderCircle,
Mic,
Music,
Pause,
PenLine,
Play,
Plus,
RefreshCw,
Save,
Settings2,
SkipBack,
SkipForward,
Sparkles,
Square,
Trash2,
Upload,
Volume2,
WandSparkles,
X,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import {
MUSE_VOICES,
buildCapcutPackage,
buildSrt,
copyText,
downloadBlob,
downloadText,
defaultMuseVoice,
fmtClock,
motionFrameAt,
museVoiceById,
sceneClipReady,
projectJson,
promptPack,
sceneFrameUrls,
sceneVoiceReady,
scheduleMusic,
scriptText,
shareOrDownloadFile,
slugify,
storyboardCsv,
type Project,
type Scene,
} from "./lib";
import { exportWebm } from "./exportVideo";

const FIELDS = actionFields<typeof Actions>();

type LanguageMode = Project["languageMode"];
type Aspect = Project["aspect"];
type SubtitleMode = Project["subtitleMode"];
type VoiceLang = Project["voiceLang"];

type Settings = {
  title: string;
  idea: string;
  genre: string;
  tone: string;
  audience: string;
  languageMode: LanguageMode;
  aspect: Aspect;
  visualStyle: string;
  characterBible: string;
  voiceLang: VoiceLang;
  voiceName: string;
  museVoiceId: string;
  voiceRate: number;
  voicePitch: number;
  subtitleMode: SubtitleMode;
};

const GENRES = [
  "Kể chuyện đời sống",
  "Bài học cuộc sống",
  "Học tiếng Nhật qua câu chuyện",
  "Lịch sử / thần thoại Nhật",
  "Kinh dị ngắn",
  "Hài hước",
  "Truyện thiếu nhi",
  "Tình cảm gia đình",
  "Khoa học / khám phá",
  "Kinh doanh / khởi nghiệp",
];
const TONES = ["Ấm áp, dễ hiểu", "Hồi hộp, kịch tính", "Hài hước, nhẹ nhàng", "Sâu lắng, cảm động", "Bí ẩn, rùng rợn", "Truyền cảm hứng", "Giáo dục, rõ ràng"];
const AUDIENCES = ["Khán giả TikTok / YouTube Shorts", "Người học tiếng Nhật N5–N3", "Thiếu nhi và phụ huynh", "Khán giả yêu lịch sử Nhật", "Người xem kể chuyện đêm khuya"];
const STYLES = ["Người que 2D", "Anime Nhật", "Màu nước thiếu nhi", "3D điện ảnh", "Cắt giấy", "Truyện tranh", "Hiện thực điện ảnh", "Pixel art"];
const TEMPLATES = [
  { label: "Người que: bài học đời sống", idea: "Một nhân vật người que nghèo luôn nhường phần ngon cho mẹ, đến ngày sinh nhật mẹ mới biết mẹ đã âm thầm để dành tiền mua cho mình chiếc xe đạp cũ.", genre: "Bài học cuộc sống", style: "Người que 2D" },
  { label: "Học tiếng Nhật N5", idea: "Linh thức dậy muộn, chạy tới ga, đổi tàu và đến công ty đúng giờ; mỗi cảnh dạy một từ vựng N5 về buổi sáng kèm câu ví dụ đơn giản.", genre: "Học tiếng Nhật qua câu chuyện", style: "Anime Nhật" },
  { label: "Thần thoại Nhật", idea: "Nữ thần mặt trời Amaterasu trốn vào hang đá khiến thế gian chìm trong bóng tối, các vị thần phải tìm cách đưa ánh sáng trở lại.", genre: "Lịch sử / thần thoại Nhật", style: "Anime Nhật" },
  { label: "Kinh dị 60 giây", idea: "Một chàng trai quay video kể chuyện trong căn phòng trọ cũ và nghe tiếng gõ cửa đúng 3 giờ sáng, nhưng camera cho thấy không có ai ngoài hành lang.", genre: "Kinh dị ngắn", style: "Truyện tranh" },
  { label: "Thiếu nhi", idea: "Chú mèo cam Miu sợ nước nhưng quyết tâm học bơi để cứu chiếc thuyền giấy của bạn vịt con khỏi dòng suối.", genre: "Truyện thiếu nhi", style: "Màu nước thiếu nhi" },
];

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)] placeholder:text-[var(--dim)]";
const labelCls = "mb-1.5 block text-sm font-semibold text-[var(--text)]";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-bold text-[var(--on-accent)] shadow-sm transition hover:brightness-110 disabled:opacity-55";
const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] disabled:opacity-55";
const btnSmall =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-2)] disabled:opacity-55";
const panelCls = "rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Có lỗi xảy ra, hãy thử lại.";
}

// Downscale the scene image before sending it as the clip's reference frame.
// Sending the full-size generated image (fetch + base64 + JSON copies on top
// of a page already holding every scene image) spiked phone memory enough
// for iOS to kill the webview — the app appeared to exit by itself. A
// 1024px JPEG is plenty for image-to-video guidance and ~10x lighter.
async function encodeReferenceImage(url: string): Promise<{ dataBase64: string; mimeType: string } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob).catch(() => null);
    if (!bitmap) {
      // No bitmap decode (older webview): only send small originals.
      if (blob.size > 900_000) return null;
      return fileToBase64(new File([blob], "scene-reference", { type: blob.type || "image/jpeg" }));
    }
    try {
      const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (!jpeg) return null;
      return fileToBase64(new File([jpeg], "scene-reference.jpg", { type: "image/jpeg" }));
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  return voices;
}

function speakText(text: string, lang: VoiceLang, voiceName: string, rate: number, pitch: number, voices: SpeechSynthesisVoice[]) {
  if (!("speechSynthesis" in window) || !text.trim()) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = rate;
  utterance.pitch = pitch;
  const voice = voices.find((v) => v.name === voiceName) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
  return true;
}

function SectionTitle({ icon, children, hint }: { icon: ReactNode; children: ReactNode; hint?: string }) {
  return (
    <div className="mb-3">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--accent)]">{icon}</span>
        {children}
      </h2>
      {hint ? <p className="mt-1 text-sm text-[var(--dim)]">{hint}</p> : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      {children}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
}) {
  return (
    <Field label={label}>
      <select aria-label={label} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </Field>
  );
}

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  return (
    <Field label={label}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`rounded-full px-3.5 py-2 text-sm font-bold transition ${
              value === option.value
                ? "bg-[var(--text)] text-[var(--bg)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

const defaultSettings: Settings = {
  title: "",
  idea: "",
  genre: GENRES[0] ?? "Kể chuyện đời sống",
  tone: TONES[0] ?? "Ấm áp, dễ hiểu",
  audience: AUDIENCES[0] ?? "Khán giả TikTok / YouTube Shorts",
  languageMode: "bilingual",
  aspect: "9:16",
  visualStyle: "Người que 2D",
  characterBible: "",
  voiceLang: "vi-VN",
  voiceName: "",
  museVoiceId: defaultMuseVoice("vi").id,
  voiceRate: 1,
  voicePitch: 1,
  subtitleMode: "bilingual",
};

function MuseVoicePicker({
  value,
  onChange,
  notify,
}: {
  value: string;
  onChange: (voiceId: string, lang: "vi" | "ja") => void;
  notify: (message: string) => void;
}) {
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preview = async (voiceId: string) => {
    setPreviewingId(voiceId);
    try {
      const { url } = await api.previewMuseVoice({ voiceId });
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      await audio.play();
    } catch (error) {
      notify(errorMessage(error));
    } finally {
      setPreviewingId(null);
    }
  };
  const groups: { lang: "vi" | "ja"; label: string }[] = [
    { lang: "vi", label: "5 giọng tiếng Việt" },
    { lang: "ja", label: "5 giọng tiếng Nhật" },
  ];
  return (
    <div>
      <span className={labelCls}>Giọng đọc Muse (10 giọng — bấm nghe thử, chọn 1 giọng cho dự án)</span>
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <div key={group.lang} className="min-w-0">
            <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">{group.label}</p>
            <ul className="min-w-0 space-y-1.5">
              {MUSE_VOICES.filter((voice) => voice.lang === group.lang).map((voice) => {
                const selected = value === voice.id;
                return (
                  <li
                    key={voice.id}
                    className={`flex min-w-0 items-center gap-2 rounded-2xl border px-3 py-2 transition ${selected ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--surface)]"}`}
                  >
                    <button
                      type="button"
                      aria-pressed={selected}
                      aria-label={`Chọn giọng ${voice.name}`}
                      className="min-w-0 flex-1 text-left"
                      onClick={() => onChange(voice.id, voice.lang)}
                    >
                      <span className="flex flex-wrap items-center gap-1.5 font-extrabold">
                        {selected ? <Check size={16} className="shrink-0 text-[var(--accent)]" /> : null}
                        {voice.name}
                        <span className="rounded-full bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--dim)]">{voice.gender}</span>
                      </span>
                      <span className="block text-xs leading-snug text-[var(--dim)]">{voice.description}</span>
                    </button>
                    <button type="button" className={`${btnSmall} shrink-0`} disabled={previewingId === voice.id} onClick={() => void preview(voice.id)} aria-label={`Nghe thử giọng ${voice.name}`}>
                      {previewingId === voice.id ? <LoaderCircle className="animate-spin" size={15} /> : <Play size={15} />} Nghe thử
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-[var(--dim)]">Chọn giọng Nhật sẽ chuyển giọng đọc chính của dự án sang tiếng Nhật và ngược lại. Thu giọng từng cảnh ở tab Phân cảnh hoặc bấm “Thu giọng Muse” trong Studio; giọng sẽ vào thẳng file video xuất.</p>
    </div>
  );
}

function CreateForm({
  busy,
  onGenerate,
  onBlank,
  notify,
}: {
  busy: boolean;
  onGenerate: (settings: Settings, sceneCount: number, targetSeconds: number) => void;
  onBlank: (settings: Settings) => void;
  notify: (message: string) => void;
}) {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [sceneCount, setSceneCount] = useState(8);
  const [targetSeconds, setTargetSeconds] = useState(60);
  const [ideaError, setIdeaError] = useState("");
  const [niche, setNiche] = useState("");
  const [nicheError, setNicheError] = useState("");
  const [topics, setTopics] = useState<{ title: string; idea: string; hook: string }[]>([]);

  const suggest = useMutation({
    mutationFn: async () => await api.suggestTopics({ niche: niche.trim(), genre: settings.genre, tone: settings.tone }),
    onSuccess: (data) => setTopics(data.topics),
    onError: (error) => notify(errorMessage(error)),
  });

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings((prev) => ({ ...prev, [key]: value }));

  const validate = () => {
    if (!settings.idea.trim()) {
      setIdeaError("Hãy nhập ý tưởng câu chuyện trước đã.");
      return false;
    }
    setIdeaError("");
    return true;
  };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-[2rem] bg-[var(--stage)] text-[#f4ead9] shadow-lg">
        <div className="p-5 sm:p-8">
          <p className="flex items-center gap-2 text-sm font-bold text-[#f2b33d]">
            <span className="rec-dot h-2.5 w-2.5 rounded-full bg-[#f0563a]" /> PHÒNG DỰNG KỂ CHUYỆN AI
          </p>
          <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight sm:text-5xl">Hôm nay kể chuyện gì?</h1>
          <p className="mt-3 max-w-2xl text-base text-[#cbb894]">
            Nhập một ý tưởng, AI viết kịch bản phân cảnh song ngữ Việt–Nhật, khóa nhân vật để tạo ảnh và clip chuyển động thật cho từng cảnh, chọn 1 trong 10 giọng đọc Muse, rồi dựng video và xuất SRT / gói CapCut.
          </p>
          <div className="mt-5">
            <label htmlFor="idea" className="mb-1.5 block text-sm font-bold">
              Ý tưởng câu chuyện
            </label>
            <textarea
              id="idea"
              {...FIELDS.generateProject.idea}
              className="min-h-28 w-full rounded-2xl border border-[#4a3b2c] bg-[#211a14] px-4 py-3 text-base text-[#fff7ea] placeholder:text-[#9c8a6f]"
              placeholder="Ví dụ: Một chú mèo cam sợ nước quyết tâm học bơi để cứu bạn vịt con…"
              value={settings.idea}
              onChange={(e) => set("idea", e.target.value)}
            />
            {ideaError ? (
              <p role="alert" className="mt-1.5 text-sm font-semibold text-[#ff9a86]">
                {ideaError}
              </p>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {TEMPLATES.map((template) => (
              <button
                key={template.label}
                type="button"
                className="rounded-full border border-[#4a3b2c] bg-[#2a2119] px-3 py-1.5 text-sm font-semibold text-[#f4ead9] transition hover:border-[#f2b33d]"
                onClick={() => setSettings((prev) => ({ ...prev, idea: template.idea, genre: template.genre, visualStyle: template.style }))}
              >
                {template.label}
              </button>
            ))}
          </div>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button type="button" className={`${btnPrimary} flex-1 text-base`} disabled={busy} onClick={() => validate() && onGenerate(settings, sceneCount, targetSeconds)}>
              {busy ? <LoaderCircle className="animate-spin" size={20} /> : <Sparkles size={20} />}
              AI viết kịch bản & tạo dự án
            </button>
            <button type="button" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#4a3b2c] bg-transparent px-4 py-2.5 font-bold text-[#f4ead9] transition hover:bg-[#2a2119] disabled:opacity-55" disabled={busy} onClick={() => validate() && onBlank(settings)}>
              <PenLine size={19} /> Tạo dự án trống, tự viết
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#382c20] border-t border-[#382c20] text-center">
          {[
            ["1", "Nhập ý tưởng"],
            ["2", "AI phân cảnh + ảnh + clip thật"],
            ["3", "Dựng & xuất video"],
          ].map(([num, label]) => (
            <div key={num} className="px-2 py-3">
              <div className="font-mono text-sm font-bold text-[#f2b33d]">{num}</div>
              <div className="text-xs font-semibold text-[#cbb894] sm:text-sm">{label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className={panelCls}>
        <SectionTitle icon={<Lightbulb size={18} />} hint="Chưa có ý tưởng? Nhập ngách muốn làm, AI gợi ý 6 chủ đề gốc có hook mở đầu.">
          Gợi ý chủ đề bằng AI
        </SectionTitle>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            {...FIELDS.suggestTopics.niche}
            aria-label="Ngách hoặc chủ đề muốn khai thác"
            className={`${inputCls} flex-1`}
            placeholder="Ví dụ: đời sống ở Nhật, bài học làm người, mèo học tiếng Nhật…"
            value={niche}
            onChange={(e) => {
              setNiche(e.target.value);
              setNicheError("");
            }}
          />
          <button
            type="button"
            className={btnGhost}
            disabled={suggest.isPending}
            onClick={() => {
              if (!niche.trim()) {
                setNicheError("Hãy nhập ngách hoặc chủ đề muốn khai thác.");
                return;
              }
              suggest.mutate();
            }}
          >
            {suggest.isPending ? <LoaderCircle className="animate-spin" size={18} /> : <WandSparkles size={18} />} Gợi ý 6 chủ đề
          </button>
        </div>
        {nicheError ? (
          <p role="alert" className="mt-1.5 text-sm font-semibold text-red-600">
            {nicheError}
          </p>
        ) : null}
        {topics.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {topics.map((topic) => (
              <button
                key={topic.title}
                type="button"
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-left transition hover:border-[var(--accent)]"
                onClick={() => {
                  setSettings((prev) => ({ ...prev, title: topic.title, idea: topic.idea }));
                  setIdeaError("");
                  notify(`Đã chọn chủ đề “${topic.title}”. Bấm AI viết kịch bản để bắt đầu.`);
                }}
              >
                <span className="font-extrabold">{topic.title}</span>
                <span className="mt-1 block text-sm text-[var(--dim)]">{topic.idea}</span>
                <span className="mt-2 block text-sm font-semibold text-[var(--accent)]">Hook: {topic.hook}</span>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className={panelCls}>
        <SectionTitle icon={<Settings2 size={18} />} hint="Các lựa chọn này áp dụng cho kịch bản, prompt ảnh, giọng đọc và phụ đề của dự án.">
          Thiết lập sản xuất
        </SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tiêu đề (để trống thì AI tự đặt)">
            <input {...FIELDS.generateProject.title} aria-label="Tiêu đề dự án" className={inputCls} value={settings.title} onChange={(e) => set("title", e.target.value)} placeholder="Tên video của bạn" />
          </Field>
          <Select label="Thể loại" value={settings.genre} onChange={(v) => set("genre", v)} options={GENRES} />
          <Select label="Giọng điệu" value={settings.tone} onChange={(v) => set("tone", v)} options={TONES} />
          <Select label="Khán giả" value={settings.audience} onChange={(v) => set("audience", v)} options={AUDIENCES} />
          <Segmented
            label="Khung hình"
            value={settings.aspect}
            onChange={(v) => set("aspect", v)}
            options={[
              { value: "9:16", label: "Dọc 9:16" },
              { value: "16:9", label: "Ngang 16:9" },
              { value: "1:1", label: "Vuông 1:1" },
            ]}
          />
          <Segmented
            label="Ngôn ngữ kịch bản"
            value={settings.languageMode}
            onChange={(v) => set("languageMode", v)}
            options={[
              { value: "bilingual", label: "Việt + Nhật" },
              { value: "vi", label: "Tiếng Việt" },
              { value: "ja", label: "Tiếng Nhật" },
            ]}
          />
          <Segmented
            label="Giọng đọc chính"
            value={settings.voiceLang}
            onChange={(v) => set("voiceLang", v)}
            options={[
              { value: "vi-VN", label: "Tiếng Việt" },
              { value: "ja-JP", label: "Tiếng Nhật" },
            ]}
          />
          <Segmented
            label="Phụ đề khi dựng"
            value={settings.subtitleMode}
            onChange={(v) => set("subtitleMode", v)}
            options={[
              { value: "bilingual", label: "Việt trên · Nhật dưới" },
              { value: "vi", label: "Chỉ Việt" },
              { value: "ja", label: "Chỉ Nhật" },
              { value: "none", label: "Không phụ đề" },
            ]}
          />
        </div>

        <div className="mt-5">
          <span className={labelCls}>Phong cách hình ảnh</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Phong cách hình ảnh">
            {STYLES.map((style) => (
              <button
                key={style}
                type="button"
                aria-pressed={settings.visualStyle === style}
                onClick={() => set("visualStyle", style)}
                className={`rounded-2xl border px-3 py-3 text-left font-bold transition ${
                  settings.visualStyle === style ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]"
                }`}
              >
                {style}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <MuseVoicePicker
            value={settings.museVoiceId}
            notify={notify}
            onChange={(voiceId, lang) => setSettings((prev) => ({ ...prev, museVoiceId: voiceId, voiceLang: lang === "ja" ? "ja-JP" : "vi-VN" }))}
          />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label={`Số cảnh: ${sceneCount}`}>
            <input aria-label="Số cảnh" type="range" min={4} max={20} step={1} className="w-full accent-[var(--accent)]" value={sceneCount} onChange={(e) => setSceneCount(Number(e.target.value))} />
          </Field>
          <Field label={`Thời lượng mục tiêu: ${fmtClock(targetSeconds)}`}>
            <input aria-label="Thời lượng mục tiêu (giây)" type="range" min={20} max={300} step={5} className="w-full accent-[var(--accent)]" value={targetSeconds} onChange={(e) => setTargetSeconds(Number(e.target.value))} />
          </Field>
        </div>

        <div className="mt-4">
          <Field label="Khóa nhân vật (để trống thì AI tự tạo hồ sơ nhất quán)">
            <textarea
              {...FIELDS.generateProject.characterBible}
              aria-label="Hồ sơ khóa nhân vật"
              className={`${inputCls} min-h-20`}
              placeholder="Ví dụ: Miu, mèo cam nhỏ, bụng trắng, mắt xanh, đội mũ bơi xanh, ôm phao vàng…"
              value={settings.characterBible}
              onChange={(e) => set("characterBible", e.target.value)}
            />
          </Field>
        </div>
      </section>
    </div>
  );
}

function projectStats(project: Project) {
  const duration = project.scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const images = project.scenes.filter((s) => s.imageUrl).length;
  const motion = project.scenes.filter((s) => s.motionFrames.length > 0).length;
  const clips = project.scenes.filter((s) => sceneClipReady(s)).length;
  const pendingClips = project.scenes.filter((s) => s.videoStatus === "pending").length;
  const voices = project.scenes.filter((s) => sceneVoiceReady(project, s)).length;
  return { duration, images, motion, clips, pendingClips, voices };
}

function Library({
  projects,
  busy,
  onOpen,
  onDuplicate,
  onDelete,
  onImport,
  onCreate,
}: {
  projects: Project[];
  busy: boolean;
  onOpen: (id: number) => void;
  onDuplicate: (id: number) => void;
  onDelete: (id: number) => void;
  onImport: (file: File) => void;
  onCreate: () => void;
}) {
  const [query, setQuery] = useState("");
  const [aspectFilter, setAspectFilter] = useState("all");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const filtered = projects.filter((p) => {
    const matchesQuery = `${p.title} ${p.idea} ${p.genre}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (aspectFilter === "all" || p.aspect === aspectFilter);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-black sm:text-3xl">Thư viện dự án</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">{projects.length} dự án · kịch bản, ảnh và thiết lập được lưu tự động trong app.</p>
        </div>
        <div className="flex gap-2">
          <label className={`${btnGhost} cursor-pointer`}>
            <Upload size={18} /> Nhập JSON
            <input
              aria-label="Nhập dự án từ file JSON"
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                const file = e.target.files?.[0];
                if (file) onImport(file);
                e.target.value = "";
              }}
            />
          </label>
          <button type="button" className={btnPrimary} onClick={onCreate}>
            <Plus size={18} /> Dự án mới
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
        <input aria-label="Tìm dự án" className={inputCls} placeholder="Tìm theo tiêu đề, ý tưởng, thể loại…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Lọc theo khung hình" className={inputCls} value={aspectFilter} onChange={(e) => setAspectFilter(e.target.value)}>
          <option value="all">Mọi khung hình</option>
          <option value="9:16">Dọc 9:16</option>
          <option value="16:9">Ngang 16:9</option>
          <option value="1:1">Vuông 1:1</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <section className={`${panelCls} py-12 text-center`}>
          <Film className="mx-auto text-[var(--dim)]" size={42} />
          <h2 className="mt-3 text-lg font-extrabold">{projects.length ? "Không tìm thấy dự án phù hợp" : "Chưa có dự án nào"}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--dim)]">
            {projects.length ? "Thử đổi từ khóa hoặc bộ lọc khung hình." : "Bắt đầu bằng một ý tưởng ngắn — AI sẽ viết kịch bản phân cảnh cho bạn."}
          </p>
          <button type="button" className={`${btnPrimary} mt-4`} onClick={onCreate}>
            <Sparkles size={18} /> Tạo dự án đầu tiên
          </button>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => {
            const stats = projectStats(project);
            const cover = project.scenes.find((s) => s.imageUrl)?.imageUrl;
            return (
              <article key={project.id} className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
                <button type="button" className="relative block aspect-[16/9] w-full bg-[var(--stage)] text-left" onClick={() => onOpen(project.id)} aria-label={`Mở dự án ${project.title}`}>
                  {cover ? (
                    <img src={cover} alt={`Ảnh bìa dự án ${project.title}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full place-items-center text-[#cbb894]">
                      <span className="text-center">
                        <Clapperboard className="mx-auto" size={36} />
                        <span className="mt-2 block text-sm font-bold">Chưa tạo ảnh cảnh</span>
                      </span>
                    </span>
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-bold text-white">{project.aspect}</span>
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-xs font-bold text-white">{fmtClock(stats.duration)}</span>
                </button>
                <div className="p-4">
                  <h2 className="line-clamp-2 text-lg font-extrabold leading-snug">{project.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{project.idea}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-bold">
                    <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1">{project.genre}</span>
                    <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1">{project.visualStyle}</span>
                    <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1">
                      {project.scenes.length} cảnh · {stats.images} ảnh · {stats.clips} clip thật
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-[var(--dim)]">Cập nhật {new Date(project.updatedAt).toLocaleString("vi-VN")}</p>
                  {confirmId === project.id ? (
                    <div className="mt-3 rounded-2xl border border-red-300 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950/40">
                      <p className="font-bold">Xóa hẳn dự án này?</p>
                      <div className="mt-2 flex gap-2">
                        <button type="button" className="rounded-lg bg-red-600 px-3 py-2 font-bold text-white" disabled={busy} onClick={() => onDelete(project.id)}>
                          Xóa dự án
                        </button>
                        <button type="button" className={btnSmall} onClick={() => setConfirmId(null)}>
                          Giữ lại
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <button type="button" className={`${btnPrimary} flex-1`} onClick={() => onOpen(project.id)}>
                        <FolderOpen size={17} /> Mở studio
                      </button>
                      <button type="button" className={btnGhost} disabled={busy} onClick={() => onDuplicate(project.id)} aria-label={`Nhân bản dự án ${project.title}`}>
                        <Copy size={17} />
                      </button>
                      <button type="button" className={btnGhost} disabled={busy} onClick={() => setConfirmId(project.id)} aria-label={`Xóa dự án ${project.title}`}>
                        <Trash2 size={17} />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Player({
  project,
  index,
  setIndex,
  voices,
  notify,
}: {
  project: Project;
  index: number;
  setIndex: (index: number) => void;
  voices: SpeechSynthesisVoice[];
  notify: (message: string) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [voiceOn, setVoiceOn] = useState(true);
  const [musicOn, setMusicOn] = useState(false);
  const audioRef = useRef<{ ctx: AudioContext; stop: () => void } | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const clipVideoRef = useRef<HTMLVideoElement | null>(null);
  const clipSceneIdRef = useRef<number | null>(null);
  const scene = project.scenes[Math.min(index, Math.max(0, project.scenes.length - 1))];
  const total = project.scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const before = project.scenes.slice(0, index).reduce((sum, s) => sum + s.durationSec, 0);
  const sceneVoiceReadyNow = scene ? sceneVoiceReady(project, scene) : false;
  const sceneDuration = scene ? scene.durationSec / (voiceOn && !sceneVoiceReadyNow ? project.voiceRate : 1) : 1;

  const stopMusic = () => {
    audioRef.current?.stop();
    void audioRef.current?.ctx.close().catch(() => undefined);
    audioRef.current = null;
  };

  const speakScene = (target: Scene | undefined) => {
    if (!target || !voiceOn) return;
    voiceAudioRef.current?.pause();
    if (sceneVoiceReady(project, target) && target.audioUrl) {
      const audio = new Audio(target.audioUrl);
      voiceAudioRef.current = audio;
      void audio.play().catch(() => notify("Không phát được giọng Muse của cảnh này; video vẫn chạy theo thời lượng cảnh."));
      return;
    }
    const text = project.voiceLang === "ja-JP" ? target.narrationJa : target.narrationVi;
    if (text.trim() && !speakText(text, project.voiceLang, project.voiceName, project.voiceRate, project.voicePitch, voices)) {
      notify("Thiết bị này chưa có giọng đọc khả dụng; video vẫn phát theo thời lượng cảnh. Thu giọng Muse để có tiếng thật.");
    }
  };

  const startMusic = () => {
    if (audioRef.current) {
      void audioRef.current.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    void ctx.resume().catch(() => undefined);
    const stop = scheduleMusic(ctx, ctx.destination, total + 2, 0.07);
    audioRef.current = { ctx, stop };
  };

  const stopAll = (reset = true) => {
    setPlaying(false);
    if (reset) setElapsed(0);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    voiceAudioRef.current?.pause();
    voiceAudioRef.current = null;
    stopMusic();
  };

  useEffect(() => {
    stopAll();
    setIndex(0);
    // Reset only when switching projects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  useEffect(() => () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    voiceAudioRef.current?.pause();
    stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 0.1), 100);
    return () => window.clearInterval(timer);
  }, [playing, index]);

  // Real-motion clip playback follows the player: restart on scene change,
  // play/pause with the preview, loop if the scene outlasts the clip.
  const currentSceneId = scene?.id ?? null;
  const currentClipUrl = scene && sceneClipReady(scene) ? scene.videoUrl : null;
  useEffect(() => {
    const video = clipVideoRef.current;
    if (!video || !currentClipUrl) return;
    if (clipSceneIdRef.current !== currentSceneId) {
      clipSceneIdRef.current = currentSceneId;
      try {
        video.currentTime = 0;
      } catch {
        // not seekable yet
      }
    }
    if (playing) void video.play().catch(() => undefined);
    else video.pause();
  }, [playing, currentSceneId, currentClipUrl]);

  useEffect(() => {
    if (!playing || !scene || elapsed < sceneDuration) return;
    if (index + 1 < project.scenes.length) {
      const next = project.scenes[index + 1];
      setIndex(index + 1);
      setElapsed(0);
      speakScene(next);
    } else {
      stopAll();
      notify("Đã phát hết video xem trước.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, playing, sceneDuration, index, project.scenes.length]);

  if (!scene) {
    return (
      <section className={`${panelCls} text-center`}>
        <Film className="mx-auto text-[var(--dim)]" size={40} />
        <p className="mt-2 font-bold">Dự án chưa có cảnh nào.</p>
      </section>
    );
  }

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      if ("speechSynthesis" in window) window.speechSynthesis.pause();
      voiceAudioRef.current?.pause();
      void audioRef.current?.ctx.suspend();
      return;
    }
    setPlaying(true);
    if (musicOn) startMusic();
    if (voiceAudioRef.current && elapsed > 0 && !voiceAudioRef.current.ended) {
      void voiceAudioRef.current.play().catch(() => undefined);
    } else if ("speechSynthesis" in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    } else if (elapsed === 0) {
      speakScene(scene);
    }
  };

  const goTo = (nextIndex: number) => {
    const clamped = Math.min(project.scenes.length - 1, Math.max(0, nextIndex));
    setIndex(clamped);
    setElapsed(0);
    if (playing) speakScene(project.scenes[clamped]);
  };

  const stageWidth = project.aspect === "9:16" ? "mx-auto w-full max-w-[400px]" : project.aspect === "1:1" ? "mx-auto w-full max-w-[520px]" : "w-full";
  const frameUrls = sceneFrameUrls(scene);
  const motion = motionFrameAt(playing ? Math.min(1, elapsed / Math.max(0.1, sceneDuration)) : 0, frameUrls.length);
  const currentFrameUrl = frameUrls[motion.index];
  const nextFrameUrl = motion.alpha > 0 ? frameUrls[motion.next] : undefined;

  return (
    <div>
      <div className={`${stageWidth} relative overflow-hidden rounded-[1.6rem] bg-[var(--stage)] shadow-xl`} style={{ aspectRatio: project.aspect.replace(":", "/") }}>
        {sceneClipReady(scene) && scene.videoUrl ? (
          <video
            key={`clip-${scene.id}`}
            ref={clipVideoRef}
            src={scene.videoUrl}
            poster={scene.imageUrl ?? undefined}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={`Clip chuyển động thật cảnh ${scene.position}`}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : currentFrameUrl ? (
          <>
            <img
              key={`${scene.id}-${motion.index}`}
              src={currentFrameUrl}
              alt={scene.visual || scene.heading}
              className={`absolute inset-0 h-full w-full object-cover ${playing && frameUrls.length === 1 ? "kenburns" : ""}`}
            />
            {nextFrameUrl && nextFrameUrl !== currentFrameUrl ? (
              <img key={`${scene.id}-next-${motion.next}`} src={nextFrameUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ opacity: motion.alpha }} />
            ) : null}
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_35%,#3a2b1d,#14100c_70%)] p-8 text-center text-[#f4ead9]">
            <div>
              <ImagePlus className="mx-auto text-[#f2b33d]" size={44} />
              <p className="mt-3 text-xl font-black">{scene.heading}</p>
              <p className="mt-2 line-clamp-4 text-sm text-[#cbb894]">{scene.visual || "Cảnh này chưa có ảnh. Tạo ảnh ở tab Phân cảnh hoặc bấm Tạo ảnh thiếu."}</p>
            </div>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
        <div className="absolute left-3 top-3 rounded-full bg-black/70 px-3 py-1 text-xs font-bold text-white">
          CẢNH {scene.position}/{project.scenes.length}
        </div>
        <div className="absolute right-3 top-3 rounded-full bg-black/70 px-3 py-1 text-xs font-bold text-white">
          {sceneClipReady(scene)
            ? "Clip chuyển động thật"
            : scene.videoStatus === "pending"
              ? scene.videoQueued
                ? "Đã xếp hàng tạo clip…"
                : "Đang tạo clip thật…"
              : frameUrls.length > 1
                ? `Chuyển ảnh ${frameUrls.length} khung · dự phòng`
                : "Ảnh tĩnh · zoom khung"}
          {sceneVoiceReadyNow ? " · Giọng Muse" : ""}
        </div>
        {project.subtitleMode !== "none" ? (
          <div className="absolute inset-x-3 bottom-4 text-center">
            {(project.subtitleMode === "bilingual" || project.subtitleMode === "vi") && scene.narrationVi.trim() ? (
              <p className="mx-auto max-w-[92%] text-lg font-extrabold leading-snug text-white [text-shadow:0_2px_8px_rgba(0,0,0,.95)] sm:text-xl">{scene.narrationVi}</p>
            ) : null}
            {(project.subtitleMode === "bilingual" || project.subtitleMode === "ja") && scene.narrationJa.trim() ? (
              <p className="mx-auto mt-1 max-w-[92%] text-base font-semibold leading-snug text-[#ffd98a] [text-shadow:0_2px_8px_rgba(0,0,0,.95)]">{scene.narrationJa}</p>
            ) : null}
          </div>
        ) : null}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
          <div className="h-full bg-[var(--accent)] transition-[width] duration-100" style={{ width: `${Math.min(100, ((before + elapsed) / Math.max(1, total)) * 100)}%` }} />
        </div>
      </div>

      <div className="mx-auto mt-3 flex max-w-[560px] items-center justify-center gap-2">
        <button type="button" className={btnGhost} onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Cảnh trước">
          <SkipBack size={18} />
        </button>
        <button type="button" className={`${btnPrimary} min-w-28 sm:min-w-32`} onClick={togglePlay} aria-label={playing ? "Tạm dừng xem trước" : "Phát xem trước"}>
          {playing ? <Pause size={19} /> : <Play size={19} />} {playing ? "Tạm dừng" : "Phát"}
        </button>
        <button type="button" className={btnGhost} onClick={() => stopAll()} aria-label="Dừng xem trước">
          <Square size={17} />
        </button>
        <button type="button" className={btnGhost} onClick={() => goTo(index + 1)} disabled={index >= project.scenes.length - 1} aria-label="Cảnh tiếp theo">
          <SkipForward size={18} />
        </button>
        <span className="whitespace-nowrap font-mono text-xs font-bold sm:text-sm">
          {fmtClock(before + elapsed)} / {fmtClock(total)}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          aria-pressed={voiceOn}
          className={btnSmall}
          onClick={() => {
            const next = !voiceOn;
            setVoiceOn(next);
            if (!next) {
              if ("speechSynthesis" in window) window.speechSynthesis.cancel();
              voiceAudioRef.current?.pause();
            }
            if (next && playing) speakScene(scene);
          }}
        >
          <Volume2 size={16} /> Giọng đọc {voiceOn ? "bật" : "tắt"}
        </button>
        <button
          type="button"
          aria-pressed={musicOn}
          className={btnSmall}
          onClick={() => {
            const next = !musicOn;
            setMusicOn(next);
            if (next && playing) startMusic();
            if (!next) stopMusic();
          }}
        >
          <Music size={16} /> Nhạc nền {musicOn ? "bật" : "tắt"}
        </button>
        <button type="button" className={btnSmall} onClick={() => speakScene(scene)}>
          <Mic size={16} /> Nghe cảnh này
        </button>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8" aria-label="Dòng thời gian cảnh">
        {project.scenes.map((item, itemIndex) => (
          <button
            key={item.id}
            type="button"
            onClick={() => goTo(itemIndex)}
            aria-label={`Xem cảnh ${item.position}: ${item.heading}`}
            aria-pressed={itemIndex === index}
            className={`relative overflow-hidden rounded-xl border-2 bg-[var(--stage)] ${itemIndex === index ? "border-[var(--accent)]" : "border-transparent"}`}
            style={{ aspectRatio: project.aspect.replace(":", "/") }}
          >
            {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-xs font-bold text-[#cbb894]">Chưa ảnh</span>}
            <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">{item.position}</span>
            {sceneClipReady(item) ? (
              <span className="absolute bottom-1 right-1 rounded bg-[var(--teal)] px-1.5 py-0.5 text-[10px] font-black text-white">CLIP</span>
            ) : item.videoStatus === "pending" ? (
              <span className="absolute bottom-1 right-1 rounded bg-[var(--amber)] px-1.5 py-0.5 text-[10px] font-black text-black">{item.videoQueued ? "XẾP HÀNG" : "ĐANG TẠO"}</span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

type SceneDraft = {
  heading: string;
  narrationVi: string;
  narrationJa: string;
  visual: string;
  imagePrompt: string;
  videoPrompt: string;
  camera: string;
  durationSec: number;
};

function sceneDraft(scene: Scene): SceneDraft {
  return {
    heading: scene.heading,
    narrationVi: scene.narrationVi,
    narrationJa: scene.narrationJa,
    visual: scene.visual,
    imagePrompt: scene.imagePrompt,
    videoPrompt: scene.videoPrompt,
    camera: scene.camera,
    durationSec: scene.durationSec,
  };
}

function SceneCard({
  scene,
  project,
  busy,
  imageBusy,
  onSave,
  onDelete,
  onDuplicate,
  onMove,
  onGenerateImage,
  onGenerateMotion,
  onRequestClip,
  onSynthesizeVoice,
  motionBusy,
  clipBusy,
  voiceBusy,
  onUploadImage,
  onClearImage,
  onRewrite,
  onPreview,
  notify,
}: {
  scene: Scene;
  project: Project;
  busy: boolean;
  imageBusy: boolean;
  onSave: (scene: Scene, draft: SceneDraft) => void;
  onDelete: (scene: Scene) => void;
  onDuplicate: (scene: Scene) => void;
  onMove: (scene: Scene, direction: "up" | "down") => void;
  onGenerateImage: (scene: Scene) => void;
  onGenerateMotion: (scene: Scene) => void;
  onRequestClip: (scene: Scene) => void;
  onSynthesizeVoice: (scene: Scene) => void;
  motionBusy: boolean;
  clipBusy: boolean;
  voiceBusy: boolean;
  onUploadImage: (scene: Scene, file: File) => void;
  onClearImage: (scene: Scene) => void;
  onRewrite: (scene: Scene, instruction: string) => void;
  onPreview: (scene: Scene) => void;
  notify: (message: string) => void;
}) {
  const [draft, setDraft] = useState<SceneDraft>(() => sceneDraft(scene));
  const [snapshot, setSnapshot] = useState(() => JSON.stringify(sceneDraft(scene)));
  const [expanded, setExpanded] = useState(scene.position <= 2);
  const [rewriteOpen, setRewriteOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(draft) !== snapshot;

  useEffect(() => {
    const incoming = sceneDraft(scene);
    const incomingJson = JSON.stringify(incoming);
    if (!dirty && incomingJson !== snapshot) {
      setDraft(incoming);
      setSnapshot(incomingJson);
    }
    // Sync server changes only while the user has no unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  const set = <K extends keyof SceneDraft>(key: K, value: SceneDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const copy = async (text: string, label: string) => notify((await copyText(text)) ? `Đã sao chép ${label}.` : "Không sao chép được, hãy chọn và copy thủ công.");

  return (
    <article className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <div className="grid sm:grid-cols-[190px_1fr]">
        <div className="relative aspect-[16/9] bg-[var(--stage)] sm:aspect-auto sm:min-h-full">
          {sceneClipReady(scene) && scene.videoUrl ? (
            <video
              src={scene.videoUrl}
              poster={scene.imageUrl ?? undefined}
              controls
              muted
              loop
              playsInline
              preload="none"
              aria-label={`Xem clip chuyển động thật cảnh ${scene.position}`}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : scene.imageUrl ? (
            <img src={scene.imageUrl} alt={scene.visual || scene.heading} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="grid h-full min-h-44 place-items-center p-4 text-center text-[#cbb894]">
              <div>
                <ImagePlus className="mx-auto" size={34} />
                <p className="mt-2 text-sm font-bold">Chưa có ảnh</p>
              </div>
            </div>
          )}
          <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-xs font-bold text-white">
            {String(scene.position).padStart(2, "0")} · {scene.durationSec}s
          </span>
        </div>
        <div className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold leading-snug">{scene.heading || `Cảnh ${scene.position}`}</h3>
              <p className="mt-0.5 line-clamp-2 text-sm text-[var(--dim)]">{scene.narrationVi || "Chưa có lời kể tiếng Việt."}</p>
              {scene.narrationJa ? <p className="line-clamp-1 text-sm font-medium text-[var(--amber)]">{scene.narrationJa}</p> : null}
            </div>
            <div className="flex gap-1.5">
              <button type="button" className={btnSmall} onClick={() => onMove(scene, "up")} disabled={busy || scene.position === 1} aria-label={`Đưa cảnh ${scene.position} lên`}>
                <ChevronUp size={16} />
              </button>
              <button type="button" className={btnSmall} onClick={() => onMove(scene, "down")} disabled={busy || scene.position === project.scenes.length} aria-label={`Đưa cảnh ${scene.position} xuống`}>
                <ChevronDown size={16} />
              </button>
              <button type="button" className={btnSmall} onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                {expanded ? "Thu gọn" : "Chỉnh sửa"}
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={btnSmall} disabled={busy || imageBusy} onClick={() => onGenerateImage(scene)}>
              {imageBusy ? <LoaderCircle className="animate-spin" size={16} /> : <Sparkles size={16} />} {scene.imageUrl ? "Tạo lại ảnh" : "Tạo ảnh AI"}
            </button>
            <button
              type="button"
              className={`${btnSmall} border-[var(--teal)] font-extrabold text-[var(--teal)]`}
              disabled={busy || clipBusy || scene.videoStatus === "pending"}
              onClick={() => onRequestClip(scene)}
            >
              {clipBusy || scene.videoStatus === "pending" ? <LoaderCircle className="animate-spin" size={16} /> : <Film size={16} />}{" "}
              {scene.videoStatus === "pending"
                ? scene.videoQueued
                  ? "Đã xếp hàng tạo clip…"
                  : "Đang tạo clip thật…"
                : sceneClipReady(scene)
                  ? "Tạo lại clip thật"
                  : scene.videoStatus === "failed"
                    ? "Tạo lại clip chuyển động thật"
                    : "Tạo clip chuyển động thật"}
            </button>
            <button type="button" className={btnSmall} disabled={busy || motionBusy} onClick={() => onGenerateMotion(scene)}>
              {motionBusy ? <LoaderCircle className="animate-spin" size={16} /> : <Layers size={16} />}{" "}
              {scene.motionFrames.length ? "Tạo lại khung chuyển ảnh" : "Khung chuyển ảnh dự phòng"}
            </button>
            <button type="button" className={btnSmall} disabled={busy || voiceBusy} onClick={() => onSynthesizeVoice(scene)}>
              {voiceBusy ? <LoaderCircle className="animate-spin" size={16} /> : <Mic size={16} />}{" "}
              {scene.audioUrl ? "Thu lại giọng Muse" : "Thu giọng Muse"}
            </button>
            <label className={`${btnSmall} cursor-pointer`}>
              <Upload size={16} /> Tải ảnh lên
              <input
                aria-label={`Tải ảnh lên cho cảnh ${scene.position}`}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadImage(scene, file);
                  e.target.value = "";
                }}
              />
            </label>
            <button type="button" className={btnSmall} onClick={() => onPreview(scene)}>
              <Play size={16} /> Xem cảnh
            </button>
            <button type="button" className={btnSmall} onClick={() => void copy(scene.imagePrompt, "prompt ảnh")}>
              <Copy size={16} /> Prompt ảnh
            </button>
            <button type="button" className={btnSmall} onClick={() => void copy(scene.videoPrompt, "prompt video")}>
              <Copy size={16} /> Prompt video
            </button>
            <button type="button" className={btnSmall} disabled={busy} onClick={() => setRewriteOpen((v) => !v)}>
              <WandSparkles size={16} /> AI viết lại
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-bold">
            <span
              className={`rounded-full px-2.5 py-1 ${
                sceneClipReady(scene)
                  ? "bg-[var(--teal)] text-white"
                  : scene.videoStatus === "pending"
                    ? "bg-[var(--amber)] text-black"
                    : scene.videoStatus === "failed"
                      ? "bg-red-600 text-white"
                      : "bg-[var(--surface-2)] text-[var(--dim)]"
              }`}
            >
              {sceneClipReady(scene)
                ? "Clip chuyển động thật"
                : scene.videoStatus === "pending"
                  ? scene.videoQueued
                    ? "Đã xếp hàng tạo clip (tự chạy ở nền)"
                    : "Đang tạo clip thật ở nền…"
                  : scene.videoStatus === "failed"
                    ? "Tạo clip thật thất bại"
                    : "Chưa có clip chuyển động thật"}
            </span>
            {!sceneClipReady(scene) ? (
              <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[var(--dim)]">
                {scene.motionFrames.length ? `Dự phòng: chuyển ảnh ${scene.motionFrames.length + 1} khung` : "Dự phòng: ảnh tĩnh zoom khung"}
              </span>
            ) : null}
            <span className={`rounded-full px-2.5 py-1 ${sceneVoiceReady(project, scene) ? "bg-[var(--teal)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
              {sceneVoiceReady(project, scene)
                ? `Giọng Muse: ${museVoiceById(scene.audioVoiceId)?.name ?? "đã thu"}`
                : scene.audioUrl
                  ? "Giọng Muse đã cũ (lời kể đã đổi) — thu lại"
                  : "Chưa thu giọng Muse"}
            </span>
            {scene.motionFrames.length ? (
              <span className="flex gap-1" aria-label={`Khung chuyển ảnh dự phòng cảnh ${scene.position}`}>
                {sceneFrameUrls(scene).map((url, i) => (
                  <img key={url} src={url} alt={`Khung ${i + 1} cảnh ${scene.position}`} loading="lazy" decoding="async" className="h-10 w-7 rounded-md object-cover" />
                ))}
              </span>
            ) : null}
          </div>
          {scene.videoStatus === "failed" && scene.videoError ? (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
              {scene.videoError}
            </p>
          ) : null}
          {scene.audioUrl ? (
            <audio controls preload="none" src={scene.audioUrl} aria-label={`Nghe giọng Muse cảnh ${scene.position}`} className="mt-2 h-10 w-full max-w-sm" />
          ) : null}
          {rewriteOpen ? (
            <div className="mt-3 rounded-2xl bg-[var(--surface-2)] p-3">
              <label className={labelCls} htmlFor={`rewrite-${scene.id}`}>
                Yêu cầu viết lại cảnh {scene.position}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={`rewrite-${scene.id}`}
                  {...FIELDS.rewriteScene.instruction}
                  className={`${inputCls} flex-1`}
                  placeholder="Ví dụ: hài hơn, ngắn lại, thêm cú twist, tiếng Nhật N5 dễ hơn…"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                />
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={busy}
                  onClick={() => {
                    if (!instruction.trim()) {
                      notify("Hãy nhập yêu cầu viết lại.");
                      return;
                    }
                    onRewrite(scene, instruction.trim());
                    setRewriteOpen(false);
                  }}
                >
                  <Sparkles size={17} /> Viết lại
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="border-t border-[var(--border)] p-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Tên cảnh">
              <input {...FIELDS.updateScene.heading} aria-label={`Tên cảnh ${scene.position}`} className={inputCls} value={draft.heading} onChange={(e) => set("heading", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Thời lượng (giây)">
                <input
                  {...FIELDS.updateScene.durationSec}
                  aria-label={`Thời lượng cảnh ${scene.position}`}
                  type="number"
                  className={inputCls}
                  value={draft.durationSec}
                  onChange={(e) => set("durationSec", Number(e.target.value))}
                />
              </Field>
              <Field label="Máy quay">
                <input {...FIELDS.updateScene.camera} aria-label={`Máy quay cảnh ${scene.position}`} className={inputCls} value={draft.camera} onChange={(e) => set("camera", e.target.value)} />
              </Field>
            </div>
            <Field label="Lời kể tiếng Việt">
              <textarea {...FIELDS.updateScene.narrationVi} aria-label={`Lời kể tiếng Việt cảnh ${scene.position}`} className={`${inputCls} min-h-24`} value={draft.narrationVi} onChange={(e) => set("narrationVi", e.target.value)} />
            </Field>
            <Field label="Lời kể tiếng Nhật">
              <textarea {...FIELDS.updateScene.narrationJa} aria-label={`Lời kể tiếng Nhật cảnh ${scene.position}`} className={`${inputCls} min-h-24`} value={draft.narrationJa} onChange={(e) => set("narrationJa", e.target.value)} />
            </Field>
            <Field label="Mô tả hình ảnh">
              <textarea {...FIELDS.updateScene.visual} aria-label={`Mô tả hình ảnh cảnh ${scene.position}`} className={`${inputCls} min-h-24`} value={draft.visual} onChange={(e) => set("visual", e.target.value)} />
            </Field>
            <Field label="Prompt tạo ảnh (tiếng Anh)">
              <textarea {...FIELDS.updateScene.imagePrompt} aria-label={`Prompt ảnh cảnh ${scene.position}`} className={`${inputCls} min-h-24 font-mono text-sm`} value={draft.imagePrompt} onChange={(e) => set("imagePrompt", e.target.value)} />
            </Field>
            <div className="md:col-span-2">
              <Field label="Prompt tạo video chuyển động (tiếng Anh)">
                <textarea {...FIELDS.updateScene.videoPrompt} aria-label={`Prompt video cảnh ${scene.position}`} className={`${inputCls} min-h-20 font-mono text-sm`} value={draft.videoPrompt} onChange={(e) => set("videoPrompt", e.target.value)} />
              </Field>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !dirty}
              onClick={() => {
                onSave(scene, draft);
                setSnapshot(JSON.stringify(draft));
              }}
            >
              <Save size={17} /> Lưu cảnh {dirty ? "(có thay đổi)" : ""}
            </button>
            <button type="button" className={btnGhost} disabled={busy} onClick={() => onDuplicate(scene)}>
              <Copy size={17} /> Nhân bản cảnh
            </button>
            {scene.imageUrl ? (
              <button type="button" className={btnGhost} disabled={busy} onClick={() => onClearImage(scene)}>
                <X size={17} /> Gỡ ảnh
              </button>
            ) : null}
            {confirmDelete ? (
              <>
                <span className="text-sm font-bold text-red-600">Xóa cảnh này?</span>
                <button type="button" className="rounded-xl bg-red-600 px-3.5 py-2.5 font-bold text-white" disabled={busy} onClick={() => onDelete(scene)}>
                  Xóa hẳn
                </button>
                <button type="button" className={btnGhost} onClick={() => setConfirmDelete(false)}>
                  Giữ lại
                </button>
              </>
            ) : (
              <button type="button" className={btnGhost} disabled={busy} onClick={() => setConfirmDelete(true)}>
                <Trash2 size={17} /> Xóa cảnh
              </button>
            )}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function SettingsForm({
  project,
  voices,
  busy,
  onSave,
  notify,
}: {
  project: Project;
  voices: SpeechSynthesisVoice[];
  busy: boolean;
  onSave: (settings: Settings & { caption: string; hashtags: string }) => void;
  notify: (message: string) => void;
}) {
  const initial = useMemo(
    () => ({
      title: project.title,
      idea: project.idea,
      genre: project.genre,
      tone: project.tone,
      audience: project.audience,
      languageMode: project.languageMode,
      aspect: project.aspect,
      visualStyle: project.visualStyle,
      characterBible: project.characterBible,
      voiceLang: project.voiceLang,
      voiceName: project.voiceName,
      museVoiceId: project.museVoiceId || defaultMuseVoice(project.voiceLang === "ja-JP" ? "ja" : "vi").id,
      voiceRate: project.voiceRate,
      voicePitch: project.voicePitch,
      subtitleMode: project.subtitleMode,
      caption: project.caption,
      hashtags: project.hashtags,
    }),
    [project],
  );
  const [draft, setDraft] = useState(initial);
  const [snapshot, setSnapshot] = useState(() => JSON.stringify(initial));
  const dirty = JSON.stringify(draft) !== snapshot;

  useEffect(() => {
    const incoming = JSON.stringify(initial);
    if (!dirty && incoming !== snapshot) {
      setDraft(initial);
      setSnapshot(incoming);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const matchingVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(draft.voiceLang.slice(0, 2)));

  return (
    <section className={panelCls}>
      <SectionTitle icon={<Settings2 size={18} />} hint="Đổi phong cách/khung hình sẽ áp dụng cho ảnh tạo mới và bản xuất tiếp theo; ảnh cũ giữ nguyên.">
        Cài đặt dự án & giọng đọc
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tiêu đề">
          <input {...FIELDS.updateProject.title} aria-label="Tiêu đề dự án" className={inputCls} value={draft.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Select label="Thể loại" value={draft.genre} onChange={(v) => set("genre", v)} options={GENRES.includes(draft.genre) ? GENRES : [draft.genre, ...GENRES]} />
        <div className="sm:col-span-2">
          <Field label="Ý tưởng gốc">
            <textarea {...FIELDS.updateProject.idea} aria-label="Ý tưởng gốc" className={`${inputCls} min-h-20`} value={draft.idea} onChange={(e) => set("idea", e.target.value)} />
          </Field>
        </div>
        <Select label="Giọng điệu" value={draft.tone} onChange={(v) => set("tone", v)} options={TONES.includes(draft.tone) ? TONES : [draft.tone, ...TONES]} />
        <Select label="Khán giả" value={draft.audience} onChange={(v) => set("audience", v)} options={AUDIENCES.includes(draft.audience) ? AUDIENCES : [draft.audience, ...AUDIENCES]} />
        <Segmented label="Khung hình" value={draft.aspect} onChange={(v) => set("aspect", v)} options={[{ value: "9:16", label: "Dọc 9:16" }, { value: "16:9", label: "Ngang 16:9" }, { value: "1:1", label: "Vuông 1:1" }]} />
        <Select label="Phong cách hình ảnh" value={draft.visualStyle} onChange={(v) => set("visualStyle", v)} options={STYLES.includes(draft.visualStyle) ? STYLES : [draft.visualStyle, ...STYLES]} />
        <Segmented label="Ngôn ngữ kịch bản" value={draft.languageMode} onChange={(v) => set("languageMode", v)} options={[{ value: "bilingual", label: "Việt + Nhật" }, { value: "vi", label: "Tiếng Việt" }, { value: "ja", label: "Tiếng Nhật" }]} />
        <Segmented label="Phụ đề khi dựng" value={draft.subtitleMode} onChange={(v) => set("subtitleMode", v)} options={[{ value: "bilingual", label: "Việt trên · Nhật dưới" }, { value: "vi", label: "Chỉ Việt" }, { value: "ja", label: "Chỉ Nhật" }, { value: "none", label: "Không phụ đề" }]} />
        <Segmented label="Giọng đọc chính" value={draft.voiceLang} onChange={(v) => set("voiceLang", v)} options={[{ value: "vi-VN", label: "Tiếng Việt" }, { value: "ja-JP", label: "Tiếng Nhật" }]} />
        <div className="sm:col-span-2">
          <MuseVoicePicker
            value={draft.museVoiceId}
            notify={notify}
            onChange={(voiceId, lang) => setDraft((prev) => ({ ...prev, museVoiceId: voiceId, voiceLang: lang === "ja" ? "ja-JP" : "vi-VN" }))}
          />
        </div>
        <Field label="Giọng trên thiết bị (dự phòng khi cảnh chưa thu giọng Muse)">
          <select aria-label="Giọng đọc trên thiết bị" className={inputCls} value={draft.voiceName} onChange={(e) => set("voiceName", e.target.value)}>
            <option value="">Tự chọn giọng {draft.voiceLang === "ja-JP" ? "tiếng Nhật" : "tiếng Việt"} tốt nhất</option>
            {matchingVoices.map((voice) => (
              <option key={`${voice.name}-${voice.lang}`} value={voice.name}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          {matchingVoices.length === 0 ? <p className="mt-1 text-xs text-[var(--dim)]">Thiết bị chưa báo giọng {draft.voiceLang}; app sẽ dùng giọng mặc định khi phát.</p> : null}
        </Field>
        <Field label={`Tốc độ đọc: ${draft.voiceRate.toFixed(2)}x`}>
          <input aria-label="Tốc độ đọc" type="range" min={0.6} max={1.6} step={0.05} className="w-full accent-[var(--accent)]" value={draft.voiceRate} onChange={(e) => set("voiceRate", Number(e.target.value))} />
        </Field>
        <Field label={`Cao độ giọng: ${draft.voicePitch.toFixed(2)}`}>
          <input aria-label="Cao độ giọng" type="range" min={0.5} max={1.8} step={0.05} className="w-full accent-[var(--accent)]" value={draft.voicePitch} onChange={(e) => set("voicePitch", Number(e.target.value))} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Hồ sơ khóa nhân vật (lặp vào mọi prompt ảnh)">
            <textarea {...FIELDS.updateProject.characterBible} aria-label="Hồ sơ khóa nhân vật" className={`${inputCls} min-h-24 font-mono text-sm`} value={draft.characterBible} onChange={(e) => set("characterBible", e.target.value)} />
          </Field>
          <button
            type="button"
            className={`${btnSmall} mt-2`}
            onClick={async () => notify((await copyText(draft.characterBible)) ? "Đã sao chép hồ sơ nhân vật." : "Không sao chép được.")}
          >
            <Copy size={15} /> Sao chép hồ sơ nhân vật
          </button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || !dirty}
          onClick={() => {
            if (!draft.title.trim() || !draft.idea.trim()) {
              notify("Tiêu đề và ý tưởng không được để trống.");
              return;
            }
            onSave(draft);
            setSnapshot(JSON.stringify(draft));
          }}
        >
          <Save size={17} /> Lưu cài đặt {dirty ? "(có thay đổi)" : ""}
        </button>
        <button
          type="button"
          className={btnGhost}
          onClick={() => {
            const sample = draft.voiceLang === "ja-JP" ? "こんにちは。今日も一緒に物語を楽しみましょう。" : "Xin chào, hôm nay chúng ta cùng nghe một câu chuyện thật hay nhé.";
            if (!speakText(sample, draft.voiceLang, draft.voiceName, draft.voiceRate, draft.voicePitch, voices)) notify("Thiết bị này chưa có giọng đọc khả dụng.");
          }}
        >
          <Mic size={17} /> Nghe thử giọng thiết bị
        </button>
      </div>
    </section>
  );
}

type RunAction = (
  label: string,
  run: () => Promise<{ project: Project }>,
  success?: string,
  onDone?: (project: Project) => void,
) => void;

function Studio({
  project,
  busy,
  voices,
  runAction,
  replaceProject,
  notify,
}: {
  project: Project;
  busy: boolean;
  voices: SpeechSynthesisVoice[];
  runAction: RunAction;
  replaceProject: (project: Project) => void;
  notify: (message: string) => void;
}) {
  const [tab, setTab] = useState<"build" | "scenes" | "settings" | "publish">("build");
  const [playerIndex, setPlayerIndex] = useState(0);
  const [batch, setBatch] = useState<{ done: number; total: number; running: boolean; label: string }>({ done: 0, total: 0, running: false, label: "" });
  const batchCancel = useRef(false);
  const [imageBusyId, setImageBusyId] = useState<number | null>(null);
  const [motionBusyId, setMotionBusyId] = useState<number | null>(null);
  const [clipBusyId, setClipBusyId] = useState<number | null>(null);
  const [voiceBusyId, setVoiceBusyId] = useState<number | null>(null);
  const [exporting, setExporting] = useState<{ ratio: number; label: string } | null>(null);
  const exportCancel = useRef(false);
  const [exported, setExported] = useState<{ blob: Blob; url: string; fileName: string } | null>(null);
  const exportedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (exported) exportedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [exported]);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [exportMusic, setExportMusic] = useState(true);
  const [platform, setPlatform] = useState("TikTok");
  const [captionDraft, setCaptionDraft] = useState(project.caption);
  const [hashtagsDraft, setHashtagsDraft] = useState(project.hashtags);
  const [regenCount, setRegenCount] = useState(Math.min(20, Math.max(4, project.scenes.length || 8)));
  const [regenSeconds, setRegenSeconds] = useState(60);
  const [confirmRegen, setConfirmRegen] = useState(false);

  useEffect(() => {
    setCaptionDraft(project.caption);
    setHashtagsDraft(project.hashtags);
  }, [project.id, project.caption, project.hashtags]);

  const stats = projectStats(project);
  const slug = slugify(project.title);
  const missingImages = project.scenes.filter((s) => !s.imageUrl);
  const readiness = [
    { label: "Kịch bản phân cảnh", ok: project.scenes.length > 0 && project.scenes.every((s) => s.narrationVi.trim()), detail: `${project.scenes.length} cảnh` },
    { label: "Ảnh nhất quán nhân vật", ok: missingImages.length === 0 && project.scenes.length > 0, detail: `${stats.images}/${project.scenes.length} ảnh` },
    {
      label: "Clip chuyển động thật",
      ok: stats.clips === project.scenes.length && project.scenes.length > 0,
      detail: stats.pendingClips ? `${stats.clips}/${project.scenes.length} clip · đang tạo ${stats.pendingClips}` : `${stats.clips}/${project.scenes.length} cảnh có clip thật`,
    },
    {
      label: `Giọng Muse (${museVoiceById(project.museVoiceId)?.name ?? defaultMuseVoice(project.voiceLang === "ja-JP" ? "ja" : "vi").name})`,
      ok: stats.voices === project.scenes.length && project.scenes.length > 0,
      detail: `${stats.voices}/${project.scenes.length} cảnh đã thu`,
    },
    { label: "Phụ đề tiếng Nhật", ok: project.scenes.length > 0 && project.scenes.every((s) => s.narrationJa.trim()), detail: "Việt trên · Nhật dưới" },
    { label: "Caption đăng bài", ok: Boolean(project.caption.trim()), detail: project.caption ? "Đã có caption" : "Chưa viết caption" },
  ];

  const generateOneImage = async (scene: Scene) => {
    setImageBusyId(scene.id);
    try {
      const { project: updated } = await api.generateSceneImage({ id: scene.id });
      replaceProject(updated);
      notify(`Đã tạo ảnh cảnh ${scene.position}.`);
    } catch (error) {
      notify(errorMessage(error));
    } finally {
      setImageBusyId(null);
    }
  };

  const runBatch = async (
    label: string,
    targets: Scene[],
    emptyMessage: string,
    run: (scene: Scene) => Promise<{ project: Project }>,
    setBusyId: (id: number | null) => void,
  ) => {
    if (!targets.length) {
      notify(emptyMessage);
      return;
    }
    batchCancel.current = false;
    setBatch({ done: 0, total: targets.length, running: true, label });
    let done = 0;
    for (const scene of targets) {
      if (batchCancel.current) break;
      setBusyId(scene.id);
      try {
        const { project: updated } = await run(scene);
        replaceProject(updated);
        done += 1;
        setBatch({ done, total: targets.length, running: true, label });
      } catch (error) {
        notify(`Cảnh ${scene.position}: ${errorMessage(error)}`);
        break;
      }
    }
    setBusyId(null);
    setBatch({ done, total: targets.length, running: false, label });
    notify(batchCancel.current ? `Đã dừng ${label.toLowerCase()} (${done}/${targets.length}).` : `Đã xong ${label.toLowerCase()}: ${done}/${targets.length} cảnh.`);
  };

  const missingMotion = project.scenes.filter((scene) => scene.motionFrames.length === 0);
  const missingClips = project.scenes.filter((scene) => !sceneClipReady(scene) && scene.videoStatus !== "pending");
  const missingVoice = project.scenes.filter((scene) => !sceneVoiceReady(project, scene));

  // While any clip is queued/generating in the background, poll just this
  // project for results (the save action also invalidates queries; polling
  // is the safety net and nudges the server queue if it stalled). The queue
  // itself runs server-side, so closing the app does not stop clip creation.
  const hasPendingClip = project.scenes.some((scene) => scene.videoStatus === "pending");
  useEffect(() => {
    if (!hasPendingClip) return;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const { project: fresh } = await api.getProject({ id: project.id });
          replaceProject(fresh);
        } catch {
          // keep polling; a transient failure should not lose the clip
        }
      })();
    }, 10000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPendingClip, project.id]);

  // Announce clip results as they land.
  const pendingClipIds = useRef<Set<number>>(new Set());
  useEffect(() => {
    const previous = pendingClipIds.current;
    for (const scene of project.scenes) {
      if (!previous.has(scene.id)) continue;
      if (scene.videoStatus === "ready") notify(`Clip chuyển động thật cảnh ${scene.position} đã xong — bấm Phát xem trước để xem nhân vật cử động.`);
      else if (scene.videoStatus === "failed") notify(`Tạo clip cảnh ${scene.position} chưa được: ${scene.videoError || "lỗi không rõ, hãy thử lại."}`);
    }
    pendingClipIds.current = new Set(project.scenes.filter((scene) => scene.videoStatus === "pending").map((scene) => scene.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.scenes]);

  const batchImages = (onlyMissing: boolean) =>
    runBatch(
      onlyMissing ? "Tạo ảnh thiếu" : "Tạo lại tất cả ảnh",
      onlyMissing ? missingImages : project.scenes,
      onlyMissing ? "Mọi cảnh đã có ảnh rồi." : "Dự án chưa có cảnh nào.",
      (scene) => api.generateSceneImage({ id: scene.id }),
      setImageBusyId,
    );

  const batchMotion = () =>
    runBatch(
      "Tạo khung chuyển ảnh dự phòng",
      missingMotion,
      "Mọi cảnh đã có khung chuyển ảnh dự phòng rồi.",
      (scene) => api.generateSceneMotion({ id: scene.id }),
      setMotionBusyId,
    );

  const batchVoice = () =>
    runBatch("Thu giọng Muse", missingVoice, "Mọi cảnh đã có giọng Muse khớp lời kể rồi.", (scene) => api.synthesizeSceneVoice({ id: scene.id }), setVoiceBusyId);

  const generateOneMotion = async (scene: Scene) => {
    setMotionBusyId(scene.id);
    try {
      const { project: updated } = await api.generateSceneMotion({ id: scene.id });
      replaceProject(updated);
      notify(`Đã tạo khung chuyển ảnh dự phòng cho cảnh ${scene.position}. Đây là chuyển ảnh tĩnh, chưa phải clip cử động thật.`);
    } catch (error) {
      notify(errorMessage(error));
    } finally {
      setMotionBusyId(null);
    }
  };

  // Enqueue one scene's clip on the server-side queue. This returns in
  // seconds; generation continues in the background even if the app is
  // closed, and results land via the polling effect above.
  const requestClip = async (scene: Scene, options?: { quiet?: boolean }): Promise<boolean> => {
    setClipBusyId(scene.id);
    try {
      let target = scene;
      if (!target.imageUrl) {
        if (!options?.quiet) notify(`Cảnh ${scene.position} chưa có ảnh — tạo ảnh trước để làm khung đầu cho clip…`);
        const { project: updated } = await api.generateSceneImage({ id: scene.id });
        replaceProject(updated);
        target = updated.scenes.find((item) => item.id === scene.id) ?? target;
      }
      const encoded = target.imageUrl ? await encodeReferenceImage(target.imageUrl) : null;
      const { project: updated, started, queued } = await api.requestSceneClip({
        id: scene.id,
        imageBase64: encoded?.dataBase64 ?? "",
        imageMimeType: encoded?.mimeType ?? "",
      });
      replaceProject(updated);
      const updatedScene = updated.scenes.find((item) => item.id === scene.id);
      if (!options?.quiet) {
        if (started && queued) {
          notify(`Đã xếp hàng tạo clip cảnh ${scene.position}. App tạo lần lượt từng cảnh ở nền — đóng app cũng không sao, mở lại sẽ thấy clip.`);
        } else if (started) {
          notify(`Đang tạo clip chuyển động thật cho cảnh ${scene.position} ở nền (vài phút). Đóng app cũng không sao, xong mở lại sẽ thấy clip.`);
        } else if (updatedScene?.videoStatus === "pending") {
          notify(`Clip cảnh ${scene.position} đã xếp hàng/đang được tạo rồi, chờ thêm chút nhé.`);
        } else {
          notify(updatedScene?.videoError || `Chưa khởi động được việc tạo clip cảnh ${scene.position}.`);
        }
      }
      return started || updatedScene?.videoStatus === "pending";
    } catch (error) {
      if (!options?.quiet) notify(errorMessage(error));
      return false;
    } finally {
      setClipBusyId(null);
    }
  };

  // Batch = enqueue every missing scene, then stop. The server generates
  // clips one at a time in the background; the phone never has to stay open
  // (the old design waited up to 12 minutes per scene in-page, which got
  // the webview killed on iPhone — the app appeared to exit by itself).
  const batchClips = async () => {
    if (!missingClips.length) {
      notify(hasPendingClip ? "Clip còn thiếu đã xếp hàng/đang được tạo ở nền rồi." : "Mọi cảnh đã có clip chuyển động thật rồi.");
      return;
    }
    batchCancel.current = false;
    setBatch({ done: 0, total: missingClips.length, running: true, label: "Xếp hàng tạo clip chuyển động thật" });
    let queuedCount = 0;
    for (const scene of missingClips) {
      if (batchCancel.current) break;
      const accepted = await requestClip(scene, { quiet: true });
      if (accepted) queuedCount += 1;
      setBatch({ done: queuedCount, total: missingClips.length, running: true, label: "Xếp hàng tạo clip chuyển động thật" });
    }
    setBatch({ done: queuedCount, total: missingClips.length, running: false, label: "Xếp hàng tạo clip chuyển động thật" });
    notify(
      queuedCount
        ? `Đã xếp hàng ${queuedCount}/${missingClips.length} cảnh. App tự tạo clip lần lượt ở nền, mỗi cảnh vài phút — đóng app cũng không sao, mở lại vào Studio sẽ thấy clip dần hiện. Nếu hết hạn mức tạo video, các cảnh còn lại sẽ báo rõ trên thẻ cảnh.`
        : "Chưa xếp hàng được cảnh nào. Hãy thử lại, hoặc tạo clip từng cảnh để xem lỗi cụ thể.",
    );
  };

  const synthesizeOneVoice = async (scene: Scene) => {
    setVoiceBusyId(scene.id);
    try {
      const { project: updated } = await api.synthesizeSceneVoice({ id: scene.id });
      replaceProject(updated);
      notify(`Đã thu giọng Muse cho cảnh ${scene.position} và khớp thời lượng cảnh theo tiếng thật.`);
    } catch (error) {
      notify(errorMessage(error));
    } finally {
      setVoiceBusyId(null);
    }
  };

  const downloadPromptJson = () => {
    const pack = promptPack(project);
    const chunks: (typeof pack.scenes)[] = [];
    for (let i = 0; i < pack.scenes.length; i += 40) chunks.push(pack.scenes.slice(i, i + 40));
    chunks.forEach((chunk, index) => {
      window.setTimeout(() => {
        downloadText(
          JSON.stringify({ ...pack, part: index + 1, totalParts: chunks.length, scenes: chunk }, null, 2),
          chunks.length > 1 ? `${slug}-prompts-part-${index + 1}.json` : `${slug}-prompts.json`,
          "application/json;charset=utf-8",
        );
      }, index * 450);
    });
    notify(chunks.length > 1 ? `Đã chia prompt JSON thành ${chunks.length} phần, mỗi phần tối đa 40 cảnh.` : "Đã tải prompt JSON.");
  };

  const exportVideo = async () => {
    exportCancel.current = false;
    setExporting({ ratio: 0, label: "Chuẩn bị xuất video…" });
    try {
      const result = await exportWebm(project, {
        burnSubtitles,
        music: exportMusic,
        onProgress: (ratio, label) => setExporting({ ratio, label }),
        isCancelled: () => exportCancel.current,
      });
      const fileName = `${slug}.${result.extension}`;
      setExported((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { blob: result.blob, url: URL.createObjectURL(result.blob), fileName };
      });
      notify(
        `Đã dựng xong video ${result.extension.toUpperCase()} (${(result.blob.size / 1024 / 1024).toFixed(1)} MB). Bấm “Lưu / Chia sẻ video” ngay bên dưới để lưu về máy.`,
      );
    } catch (error) {
      notify(errorMessage(error));
    } finally {
      setExporting(null);
    }
  };

  const tabs = [
    { id: "build" as const, label: "Dựng video", icon: <Film size={17} /> },
    { id: "scenes" as const, label: `Phân cảnh (${project.scenes.length})`, icon: <Layers size={17} /> },
    { id: "settings" as const, label: "Cài đặt & giọng", icon: <Settings2 size={17} /> },
    { id: "publish" as const, label: "Xuất bản", icon: <Download size={17} /> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--accent)]">
            <Clapperboard size={17} /> {project.genre} · {project.visualStyle} · {project.aspect}
          </p>
          <h1 className="mt-1 text-2xl font-black leading-tight sm:text-4xl">{project.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-[var(--dim)]">{project.idea}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-center">
            <div className="font-mono text-lg font-black">{fmtClock(stats.duration)}</div>
            <div className="text-xs font-semibold text-[var(--dim)]">thời lượng</div>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-center">
            <div className="font-mono text-lg font-black">
              {stats.images}/{project.scenes.length}
            </div>
            <div className="text-xs font-semibold text-[var(--dim)]">ảnh cảnh</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 sm:grid-cols-4" role="tablist" aria-label="Khu vực studio">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-sm font-extrabold transition ${tab === item.id ? "bg-[var(--text)] text-[var(--bg)]" : "text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"}`}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {exported ? (
        <section ref={exportedRef} className={`${panelCls} scroll-mt-24`} aria-label="Video vừa xuất">
          <SectionTitle icon={<Check size={18} />} hint="Video đã dựng xong ngay trên thiết bị này. Xem thử rồi bấm Lưu / Chia sẻ để lưu vào Tệp hoặc Ảnh (trên iPhone chọn “Lưu vào Tệp” / “Lưu video”).">
            Video vừa xuất: {exported.fileName}
          </SectionTitle>
          <video
            src={exported.url}
            controls
            playsInline
            preload="metadata"
            aria-label="Xem thử video vừa xuất"
            className={`mx-auto w-full rounded-2xl bg-black ${project.aspect === "9:16" ? "max-w-[360px]" : "max-w-[640px]"}`}
            style={{ aspectRatio: project.aspect.replace(":", "/") }}
          />
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={async () => {
                const outcome = await shareOrDownloadFile(exported.blob, exported.fileName);
                if (outcome === "shared") notify("Đã mở bảng chia sẻ — chọn Lưu vào Tệp hoặc Lưu video để giữ file trên máy.");
                else if (outcome === "downloaded") notify("Đã tải video xuống thiết bị.");
              }}
            >
              <Download size={18} /> Lưu / Chia sẻ video
            </button>
            <a className={btnGhost} href={exported.url} download={exported.fileName}>
              <Download size={17} /> Tải trực tiếp
            </a>
            <button
              type="button"
              className={btnGhost}
              onClick={() => {
                URL.revokeObjectURL(exported.url);
                setExported(null);
              }}
            >
              <X size={17} /> Đóng
            </button>
          </div>
        </section>
      ) : null}

      {tab === "build" ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,.85fr)]">
          <section className={panelCls}>
            <SectionTitle icon={<Play size={18} />} hint="Cảnh có clip sẽ phát chuyển động nhân vật thật; cảnh chưa có clip dùng chuyển ảnh/zoom dự phòng và được ghi rõ trên khung hình. Phụ đề Việt trên Nhật dưới, giọng Muse đã thu hoặc giọng thiết bị, nhạc nền tự tạo.">
              Xem trước video
            </SectionTitle>
            <Player project={project} index={playerIndex} setIndex={setPlayerIndex} voices={voices} notify={notify} />
          </section>
          <div className="space-y-4">
            <section className={panelCls}>
              <SectionTitle icon={<Check size={18} />}>Mức sẵn sàng sản xuất</SectionTitle>
              <ul className="space-y-2.5">
                {readiness.map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-2)] px-3.5 py-3">
                    <span className="flex items-center gap-2.5 font-bold">
                      <span className={`grid h-7 w-7 place-items-center rounded-full ${item.ok ? "bg-[var(--teal)] text-white" : "bg-[var(--border)] text-[var(--dim)]"}`}>
                        {item.ok ? <Check size={16} /> : <Clock3 size={16} />}
                      </span>
                      {item.label}
                    </span>
                    <span className="text-sm font-semibold text-[var(--dim)]">{item.detail}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button type="button" className={btnPrimary} disabled={batch.running || busy} onClick={() => void batchClips()}>
                  {batch.running ? <LoaderCircle className="animate-spin" size={18} /> : <Film size={18} />}
                  Tạo clip thật còn thiếu ({missingClips.length})
                </button>
                <button type="button" className={btnPrimary} disabled={batch.running || busy} onClick={() => void batchVoice()}>
                  {batch.running ? <LoaderCircle className="animate-spin" size={18} /> : <Mic size={18} />}
                  Thu giọng Muse còn thiếu ({missingVoice.length})
                </button>
                <button type="button" className={btnGhost} disabled={batch.running || busy} onClick={() => void batchImages(true)}>
                  <ImagePlus size={17} /> Tạo ảnh thiếu ({missingImages.length})
                </button>
                <button type="button" className={btnGhost} disabled={batch.running || busy} onClick={() => void batchMotion()}>
                  <Layers size={17} /> Khung chuyển ảnh dự phòng ({missingMotion.length})
                </button>
                <button type="button" className={btnGhost} disabled={batch.running || busy} onClick={() => void batchImages(false)}>
                  <RefreshCw size={17} /> Tạo lại tất cả ảnh
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--dim)]">
                Clip thật do Muse tạo ở nền từ ảnh cảnh, mỗi cảnh vài phút và tự tạo lần lượt từng cảnh theo hàng đợi phía máy chủ — bấm xếp hàng xong đóng app cũng không sao, mở lại sẽ thấy clip dần hiện. Nhân vật cử động thật theo hành động, không phải zoom hay chuyển ảnh. Cảnh chưa có clip sẽ dùng chuyển
                ảnh/zoom dự phòng khi xem và xuất. Tạo lại ảnh của cảnh sẽ xóa clip và khung dự phòng cũ của cảnh đó.
              </p>
              {batch.running || batch.total > 0 ? (
                <div className="mt-3">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span>
                      {batch.label || "Hàng loạt"}: {batch.done}/{batch.total}
                    </span>
                    {batch.running ? (
                      <button type="button" className={btnSmall} onClick={() => (batchCancel.current = true)}>
                        <Square size={14} /> Dừng
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div className="h-full bg-[var(--teal)] transition-[width]" style={{ width: `${batch.total ? (batch.done / batch.total) * 100 : 0}%` }} />
                  </div>
                </div>
              ) : null}
            </section>

            <section className={panelCls}>
              <SectionTitle icon={<Download size={18} />} hint="Video dựng ngay trên thiết bị theo đúng thời lượng cảnh (MP4 trên iPhone/máy hỗ trợ, còn lại WebM), gồm clip chuyển động thật của các cảnh đã tạo (cảnh chưa có clip dùng ảnh dự phòng) và giọng Muse đã thu; dựng xong sẽ hiện nút Lưu / Chia sẻ để lưu về máy.">
                Xuất nhanh
              </SectionTitle>
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 font-semibold">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={burnSubtitles} onChange={(e) => setBurnSubtitles(e.target.checked)} />
                  Cháy phụ đề vào video
                </label>
                <label className="flex items-center gap-2.5 font-semibold">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={exportMusic} onChange={(e) => setExportMusic(e.target.checked)} />
                  Nhạc nền nhẹ tự tạo
                </label>
              </div>
              {exporting ? (
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2 text-sm font-bold">
                    <span>{exporting.label}</span>
                    <button type="button" className={btnSmall} onClick={() => (exportCancel.current = true)}>
                      Hủy xuất
                    </button>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div className="h-full bg-[var(--accent)] transition-[width]" style={{ width: `${Math.round(exporting.ratio * 100)}%` }} />
                  </div>
                </div>
              ) : (
                <button type="button" className={`${btnPrimary} mt-4 w-full`} onClick={() => void exportVideo()}>
                  <Film size={19} /> Xuất video ({fmtClock(stats.duration)})
                </button>
              )}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => {
                    downloadText(buildSrt(project, "bilingual"), `${slug}-song-ngu.srt`);
                    notify("Đã tải phụ đề song ngữ Việt trên, Nhật dưới.");
                  }}
                >
                  <Captions size={17} /> SRT song ngữ
                </button>
                <button type="button" className={btnGhost} onClick={() => setTab("publish")}>
                  <FileArchive size={17} /> Gói CapCut…
                </button>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {tab === "scenes" ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[var(--dim)]">Sửa lời kể, prompt và thời lượng từng cảnh; tạo ảnh, clip chuyển động thật và thu giọng Muse riêng lẻ hoặc hàng loạt.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnGhost} disabled={batch.running || busy} onClick={() => void batchImages(true)}>
                <ImagePlus size={17} /> Tạo ảnh thiếu ({missingImages.length})
              </button>
              <button type="button" className={btnPrimary} disabled={batch.running || busy} onClick={() => void batchClips()}>
                <Film size={17} /> Clip thật thiếu ({missingClips.length})
              </button>
              <button type="button" className={btnGhost} disabled={batch.running || busy} onClick={() => void batchMotion()}>
                <Layers size={17} /> Khung chuyển ảnh ({missingMotion.length})
              </button>
              <button type="button" className={btnGhost} disabled={batch.running || busy} onClick={() => void batchVoice()}>
                <Mic size={17} /> Giọng Muse thiếu ({missingVoice.length})
              </button>
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => runAction("Thêm cảnh", () => api.addScene({ projectId: project.id }), "Đã thêm cảnh mới ở cuối.")}>
                <Plus size={17} /> Thêm cảnh
              </button>
            </div>
          </div>
          {batch.running ? (
            <p role="status" className="rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold">
              Đang {batch.label.toLowerCase() || "xử lý hàng loạt"} {batch.done}/{batch.total}…{" "}
              <button type="button" className="ml-2 underline" onClick={() => (batchCancel.current = true)}>
                Dừng
              </button>
            </p>
          ) : null}
          {project.scenes.map((scene) => (
            <SceneCard
              key={scene.id}
              scene={scene}
              project={project}
              busy={busy}
              imageBusy={imageBusyId === scene.id}
              motionBusy={motionBusyId === scene.id}
              clipBusy={clipBusyId === scene.id}
              voiceBusy={voiceBusyId === scene.id}
              onGenerateMotion={(target) => void generateOneMotion(target)}
              onRequestClip={(target) => void requestClip(target)}
              onSynthesizeVoice={(target) => void synthesizeOneVoice(target)}
              notify={notify}
              onSave={(target, draft) => runAction("Lưu cảnh", () => api.updateScene({ id: target.id, ...draft }), `Đã lưu cảnh ${target.position}.`)}
              onDelete={(target) => runAction("Xóa cảnh", () => api.deleteScene({ id: target.id }), `Đã xóa cảnh ${target.position}.`)}
              onDuplicate={(target) => runAction("Nhân bản cảnh", () => api.duplicateScene({ id: target.id }), `Đã nhân bản cảnh ${target.position}.`)}
              onMove={(target, direction) => runAction("Sắp xếp cảnh", () => api.moveScene({ id: target.id, direction }))}
              onGenerateImage={(target) => void generateOneImage(target)}
              onUploadImage={(target, file) => {
                void (async () => {
                  try {
                    const encoded = await fileToBase64(file);
                    runAction("Tải ảnh cảnh", () => api.uploadSceneImage({ id: target.id, dataBase64: encoded.dataBase64, mimeType: encoded.mimeType, fileName: file.name }), `Đã gắn ảnh tải lên cho cảnh ${target.position}.`);
                  } catch (error) {
                    notify(errorMessage(error));
                  }
                })();
              }}
              onClearImage={(target) => runAction("Gỡ ảnh cảnh", () => api.clearSceneImage({ id: target.id }), `Đã gỡ ảnh cảnh ${target.position}.`)}
              onRewrite={(target, instruction) => runAction("AI viết lại cảnh", () => api.rewriteScene({ id: target.id, instruction }), `AI đã viết lại cảnh ${target.position}.`)}
              onPreview={(target) => {
                setPlayerIndex(target.position - 1);
                setTab("build");
              }}
            />
          ))}
          <button type="button" className={`${btnGhost} w-full`} disabled={busy} onClick={() => runAction("Thêm cảnh", () => api.addScene({ projectId: project.id }), "Đã thêm cảnh mới ở cuối.")}>
            <Plus size={17} /> Thêm cảnh tiếp theo
          </button>
        </div>
      ) : null}

      {tab === "settings" ? (
        <div className="space-y-4">
          <SettingsForm
            project={project}
            voices={voices}
            busy={busy}
            notify={notify}
            onSave={(settings) => runAction("Lưu cài đặt", () => api.updateProject({ id: project.id, ...settings }), "Đã lưu cài đặt dự án.")}
          />
          <section className={panelCls}>
            <SectionTitle icon={<RefreshCw size={18} />} hint="AI viết lại toàn bộ kịch bản từ ý tưởng và cài đặt hiện tại. Cảnh và ảnh hiện tại sẽ bị thay thế.">
              Viết lại toàn bộ kịch bản bằng AI
            </SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Số cảnh mới: ${regenCount}`}>
                <input aria-label="Số cảnh khi viết lại" type="range" min={4} max={20} step={1} className="w-full accent-[var(--accent)]" value={regenCount} onChange={(e) => setRegenCount(Number(e.target.value))} />
              </Field>
              <Field label={`Thời lượng mục tiêu: ${fmtClock(regenSeconds)}`}>
                <input aria-label="Thời lượng khi viết lại" type="range" min={20} max={300} step={5} className="w-full accent-[var(--accent)]" value={regenSeconds} onChange={(e) => setRegenSeconds(Number(e.target.value))} />
              </Field>
            </div>
            {confirmRegen ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-red-300 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/40">
                <span className="font-bold">Thay toàn bộ {project.scenes.length} cảnh và ảnh hiện tại?</span>
                <button
                  type="button"
                  className="rounded-xl bg-red-600 px-3.5 py-2.5 font-bold text-white"
                  disabled={busy}
                  onClick={() => {
                    setConfirmRegen(false);
                    runAction("AI viết lại kịch bản", () => api.regenerateScript({ id: project.id, sceneCount: regenCount, targetSeconds: regenSeconds }), "AI đã viết lại toàn bộ kịch bản.");
                  }}
                >
                  Viết lại ngay
                </button>
                <button type="button" className={btnGhost} onClick={() => setConfirmRegen(false)}>
                  Giữ kịch bản cũ
                </button>
              </div>
            ) : (
              <button type="button" className={`${btnGhost} mt-4`} disabled={busy} onClick={() => setConfirmRegen(true)}>
                <Sparkles size={17} /> AI viết lại kịch bản…
              </button>
            )}
          </section>
        </div>
      ) : null}

      {tab === "publish" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className={panelCls}>
            <SectionTitle icon={<Download size={18} />} hint="Tải từng tệp riêng lẻ hoặc gói CapCut gồm ảnh, kịch bản, SRT, storyboard và prompt.">
              Tệp xuất bản
            </SectionTitle>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={async () => {
                  try {
                    notify("Đang đóng gói CapCut…");
                    downloadBlob(await buildCapcutPackage(project), `${slug}-capcut-package.zip`);
                    notify("Đã tải gói CapCut (.zip).");
                  } catch (error) {
                    notify(errorMessage(error));
                  }
                }}
              >
                <FileArchive size={18} /> Gói CapCut (.zip)
              </button>
              <button type="button" className={btnGhost} onClick={() => void exportVideo()} disabled={Boolean(exporting)}>
                <Film size={18} /> Xuất video
              </button>
              <button type="button" className={btnGhost} onClick={() => downloadText(buildSrt(project, "bilingual"), `${slug}-song-ngu.srt`)}>
                <Captions size={18} /> SRT song ngữ
              </button>
              <button type="button" className={btnGhost} onClick={() => downloadText(buildSrt(project, "vi"), `${slug}-tieng-viet.srt`)}>
                <Captions size={18} /> SRT tiếng Việt
              </button>
              <button type="button" className={btnGhost} onClick={() => downloadText(buildSrt(project, "ja"), `${slug}-tieng-nhat.srt`)}>
                <Captions size={18} /> SRT tiếng Nhật
              </button>
              <button type="button" className={btnGhost} onClick={() => downloadText(scriptText(project), `${slug}-kich-ban.txt`)}>
                <FileText size={18} /> Kịch bản (.txt)
              </button>
              <button type="button" className={btnGhost} onClick={() => downloadText(storyboardCsv(project), `${slug}-storyboard.csv`, "text/csv;charset=utf-8")}>
                <Layers size={18} /> Storyboard (.csv)
              </button>
              <button type="button" className={btnGhost} onClick={downloadPromptJson}>
                <FileJson size={18} /> Prompt JSON (chia 40 cảnh)
              </button>
              <button type="button" className={btnGhost} onClick={() => downloadText(projectJson(project), `${slug}-project.json`, "application/json;charset=utf-8")}>
                <FileJson size={18} /> Dự án JSON (nhập lại được)
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={async () => {
                  const text = project.scenes.map((s) => `Cảnh ${s.position} — ${s.heading}\nẢnh: ${s.imagePrompt}\nVideo: ${s.videoPrompt}`).join("\n\n");
                  notify((await copyText(text)) ? "Đã sao chép toàn bộ prompt ảnh + video." : "Không sao chép được.");
                }}
              >
                <Copy size={18} /> Sao chép mọi prompt
              </button>
            </div>
            {exporting ? (
              <p role="status" className="mt-3 font-bold">
                {exporting.label} {Math.round(exporting.ratio * 100)}%{" "}
                <button type="button" className="underline" onClick={() => (exportCancel.current = true)}>
                  Hủy
                </button>
              </p>
            ) : null}
            <div className="mt-4 space-y-2.5">
              <label className="flex items-center gap-2.5 font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={burnSubtitles} onChange={(e) => setBurnSubtitles(e.target.checked)} /> Cháy phụ đề vào video
              </label>
              <label className="flex items-center gap-2.5 font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={exportMusic} onChange={(e) => setExportMusic(e.target.checked)} /> Nhạc nền nhẹ tự tạo trong video
              </label>
            </div>
          </section>

          <section className={panelCls}>
            <SectionTitle icon={<Languages size={18} />} hint="AI viết caption theo nền tảng; bạn sửa trực tiếp rồi lưu và sao chép để đăng.">
              Caption & hashtag
            </SectionTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select aria-label="Nền tảng đăng video" className={`${inputCls} sm:w-44`} value={platform} onChange={(e) => setPlatform(e.target.value)}>
                <option>TikTok</option>
                <option>YouTube Shorts</option>
                <option>Facebook Reels</option>
                <option>YouTube video dài</option>
              </select>
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => runAction("AI viết caption", () => api.generateCaption({ id: project.id, platform }), `AI đã viết caption ${platform}.`)}>
                <Sparkles size={17} /> AI viết caption
              </button>
            </div>
            <div className="mt-4">
              <Field label="Caption">
                <textarea {...FIELDS.updateProject.caption} aria-label="Caption đăng bài" className={`${inputCls} min-h-32`} value={captionDraft} onChange={(e) => setCaptionDraft(e.target.value)} placeholder="Caption sẽ hiện ở đây…" />
              </Field>
            </div>
            <div className="mt-3">
              <Field label="Hashtag">
                <textarea {...FIELDS.updateProject.hashtags} aria-label="Hashtag" className={`${inputCls} min-h-16`} value={hashtagsDraft} onChange={(e) => setHashtagsDraft(e.target.value)} placeholder="#kechuyen #hoctiengnhat" />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={btnGhost}
                disabled={busy}
                onClick={() =>
                  runAction(
                    "Lưu caption",
                    () =>
                      api.updateProject({
                        id: project.id,
                        title: project.title,
                        idea: project.idea,
                        genre: project.genre,
                        tone: project.tone,
                        audience: project.audience,
                        languageMode: project.languageMode,
                        aspect: project.aspect,
                        visualStyle: project.visualStyle,
                        characterBible: project.characterBible,
                        voiceLang: project.voiceLang,
                        voiceName: project.voiceName,
                        museVoiceId: project.museVoiceId,
                        voiceRate: project.voiceRate,
                        voicePitch: project.voicePitch,
                        subtitleMode: project.subtitleMode,
                        caption: captionDraft,
                        hashtags: hashtagsDraft,
                      }),
                    "Đã lưu caption và hashtag.",
                  )
                }
              >
                <Save size={17} /> Lưu caption
              </button>
              <button
                type="button"
                className={btnGhost}
                onClick={async () => notify((await copyText(`${captionDraft}\n${hashtagsDraft}`.trim())) ? "Đã sao chép caption + hashtag." : "Không sao chép được.")}
              >
                <Copy size={17} /> Sao chép để đăng
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

const UI_STATE_KEY = "story-studio-ui";

function loadUiState(): { view: "create" | "library" | "studio"; selectedId: number | null } {
  try {
    const raw = window.localStorage.getItem(UI_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { view?: string; selectedId?: number | null };
      if (parsed.view === "create" || parsed.view === "library" || parsed.view === "studio") {
        return { view: parsed.view, selectedId: typeof parsed.selectedId === "number" ? parsed.selectedId : null };
      }
    }
  } catch {
    // storage unavailable; start fresh
  }
  return { view: "create", selectedId: null };
}

export function App() {
  const queryClient = useQueryClient();
  const voices = useVoices();
  // Restore the last screen/project: if iOS reloads the webview under memory
  // pressure while clips generate, the user lands back in the same Studio
  // instead of feeling the app "exited by itself".
  const [initialUi] = useState(loadUiState);
  const [view, setView] = useState<"create" | "library" | "studio">(initialUi.view);
  const [selectedId, setSelectedId] = useState<number | null>(initialUi.selectedId);
  useEffect(() => {
    try {
      window.localStorage.setItem(UI_STATE_KEY, JSON.stringify({ view, selectedId }));
    } catch {
      // storage unavailable; restore is best-effort
    }
  }, [view, selectedId]);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<number | null>(null);

  const notify = (message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 5200);
  };

  const projectsQuery = useQuery({ queryKey: ["projects"], queryFn: () => api.listProjects({}) });
  const projects = useMemo(() => projectsQuery.data?.projects ?? [], [projectsQuery.data]);
  const selected = projects.find((p) => p.id === selectedId) ?? null;

  const replaceProject = (project: Project) => {
    queryClient.setQueryData<{ projects: Project[] }>(["projects"], (old) => {
      const list = old?.projects ?? [];
      const exists = list.some((p) => p.id === project.id);
      const next = exists ? list.map((p) => (p.id === project.id ? project : p)) : [project, ...list];
      return { projects: [...next].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
    });
  };

  const actionMutation = useMutation({
    mutationFn: async (input: {
      label: string;
      run: () => Promise<{ project: Project }>;
      success?: string;
      onDone?: (project: Project) => void;
    }) => {
      const { project } = await input.run();
      return { project, success: input.success, onDone: input.onDone };
    },
    onSuccess: ({ project, success, onDone }) => {
      replaceProject(project);
      if (success) notify(success);
      onDone?.(project);
    },
    onError: (error) => notify(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.deleteProject({ id });
      return id;
    },
    onSuccess: (id) => {
      queryClient.setQueryData<{ projects: Project[] }>(["projects"], (old) => ({ projects: (old?.projects ?? []).filter((p) => p.id !== id) }));
      if (selectedId === id) {
        setSelectedId(null);
        setView("library");
      }
      notify("Đã xóa dự án.");
    },
    onError: (error) => notify(errorMessage(error)),
  });

  const busy = actionMutation.isPending || deleteMutation.isPending;
  const runAction: RunAction = (label, run, success, onDone) => actionMutation.mutate({ label, run, success, onDone });
  const openProject = (id: number) => {
    setSelectedId(id);
    setView("studio");
  };

  const nav = [
    { id: "create" as const, label: "Tạo mới", icon: <Sparkles size={17} /> },
    { id: "library" as const, label: `Dự án (${projects.length})`, icon: <FolderOpen size={17} /> },
    { id: "studio" as const, label: "Studio", icon: <Clapperboard size={17} /> },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] pt-safe backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent)] text-[var(--on-accent)] shadow-sm">
              <Clapperboard size={21} />
            </span>
            <div className="hidden leading-tight min-[480px]:block">
              <div className="whitespace-nowrap text-[15px] font-black sm:text-base">Phòng dựng kể chuyện</div>
              <div className="hidden text-xs font-semibold text-[var(--dim)] sm:block">Ý tưởng → kịch bản → ảnh → video</div>
            </div>
          </div>
          <nav className="flex gap-1.5" aria-label="Điều hướng chính">
            {nav.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={view === item.id}
                onClick={() => {
                  if (item.id === "studio" && !selected && projects[0]) setSelectedId(projects[0].id);
                  setView(item.id);
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-extrabold transition sm:px-3 ${view === item.id ? "bg-[var(--text)] text-[var(--bg)]" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"}`}
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.id === "create" ? "Tạo" : item.id === "library" ? "Dự án" : "Studio"}</span>
              </button>
            ))}
          </nav>
        </div>
        {busy ? (
          <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-center text-sm font-bold text-[var(--accent)]" role="status">
            <LoaderCircle className="mr-1.5 inline animate-spin" size={15} />
            Đang xử lý{actionMutation.variables?.label ? `: ${actionMutation.variables.label}` : ""}…
          </div>
        ) : null}
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-4 sm:pt-6">
        {projectsQuery.isPending ? (
          <section className={`${panelCls} py-16 text-center`}>
            <LoaderCircle className="mx-auto animate-spin text-[var(--accent)]" size={38} />
            <p className="mt-3 font-bold">Đang mở phòng dựng…</p>
          </section>
        ) : projectsQuery.isError ? (
          <section className={`${panelCls} py-12 text-center`}>
            <h1 className="text-xl font-black">Không tải được thư viện dự án</h1>
            <p className="mt-2 text-sm text-[var(--dim)]">{errorMessage(projectsQuery.error)}</p>
            <button type="button" className={`${btnPrimary} mt-4`} onClick={() => void projectsQuery.refetch()}>
              <RefreshCw size={17} /> Tải lại
            </button>
          </section>
        ) : view === "create" ? (
          <div className="space-y-5">
            <CreateForm
              busy={busy}
              notify={notify}
              onGenerate={(settings, sceneCount, targetSeconds) =>
                runAction(
                  "AI viết kịch bản",
                  () => api.generateProject({ ...settings, sceneCount, targetSeconds }),
                  "AI đã viết xong kịch bản phân cảnh. Giờ tạo ảnh cho từng cảnh nhé.",
                  (project) => openProject(project.id),
                )
              }
              onBlank={(settings) =>
                runAction("Tạo dự án trống", () => api.createBlankProject(settings), "Đã tạo dự án trống.", (project) => openProject(project.id))
              }
            />
            {projects.length ? (
              <section className={panelCls}>
                <SectionTitle icon={<FolderOpen size={18} />}>Dự án gần đây</SectionTitle>
                <div className="grid gap-2 md:grid-cols-3">
                  {projects.slice(0, 3).map((project) => (
                    <button key={project.id} type="button" className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-left transition hover:border-[var(--accent)]" onClick={() => openProject(project.id)}>
                      <span className="line-clamp-2 font-extrabold">{project.title}</span>
                      <span className="mt-1 block text-sm text-[var(--dim)]">
                        {project.scenes.length} cảnh · {fmtClock(projectStats(project).duration)} · {project.aspect}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : view === "library" ? (
          <Library
            projects={projects}
            busy={busy}
            onOpen={openProject}
            onCreate={() => setView("create")}
            onDuplicate={(id) => runAction("Nhân bản dự án", () => api.duplicateProject({ id }), "Đã nhân bản dự án.", (project) => openProject(project.id))}
            onDelete={(id) => deleteMutation.mutate(id)}
            onImport={(file) => {
              void (async () => {
                try {
                  const text = await file.text();
                  runAction("Nhập dự án JSON", () => api.importProject({ jsonText: text }), "Đã nhập dự án từ JSON.", (project) => openProject(project.id));
                } catch (error) {
                  notify(errorMessage(error));
                }
              })();
            }}
          />
        ) : selected ? (
          <Studio key={selected.id} project={selected} busy={busy} voices={voices} runAction={runAction} replaceProject={replaceProject} notify={notify} />
        ) : (
          <section className={`${panelCls} py-14 text-center`}>
            <Clapperboard className="mx-auto text-[var(--dim)]" size={44} />
            <h1 className="mt-3 text-2xl font-black">Chưa chọn dự án nào</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--dim)]">Tạo dự án mới bằng AI hoặc mở một dự án trong thư viện để vào studio dựng video.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" className={btnPrimary} onClick={() => setView("create")}>
                <Sparkles size={17} /> Tạo dự án mới
              </button>
              <button type="button" className={btnGhost} onClick={() => setView("library")}>
                <FolderOpen size={17} /> Mở thư viện
              </button>
            </div>
          </section>
        )}
      </main>

      {notice ? (
        <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl pb-safe" role="status" aria-live="polite">
          <div className="flex items-start gap-3 rounded-2xl bg-[var(--stage)] px-4 py-3.5 font-semibold text-[#fff7ea] shadow-2xl">
            <Check className="mt-0.5 shrink-0 text-[#3ec6b2]" size={19} />
            <p className="flex-1 text-sm leading-relaxed">{notice}</p>
            <button type="button" aria-label="Đóng thông báo" className="shrink-0 rounded-lg p-1 hover:bg-white/10" onClick={() => setNotice("")}>
              <X size={17} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
