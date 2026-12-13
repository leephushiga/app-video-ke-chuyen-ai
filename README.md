# App Video Kể Chuyện AI

Ứng dụng studio tạo video kể chuyện bằng AI, chạy dưới dạng một **Muse Space**
(TypeScript: React client + server actions + SQLite/Drizzle). Mã nguồn được
công khai trên GitHub để lưu trữ và tham khảo.

> Lưu ý: đây không phải trang tĩnh. App cần runtime của Muse (server actions,
> cơ sở dữ liệu, blob storage, tạo ảnh/video/giọng đọc của Muse) nên không chạy
> trực tiếp trên GitHub Pages. Bản dùng thật là bản trong Muse.

## Tính năng

- Nhập ý tưởng → AI viết kịch bản phân cảnh song ngữ Việt–Nhật, kèm hồ sơ khóa
  nhân vật để giữ nhất quán hình ảnh giữa các cảnh.
- Tạo ảnh từng cảnh hoặc hàng loạt (có phong cách Người Que 2D), sửa/viết lại
  từng cảnh, tải ảnh của mình lên.
- Clip chuyển động thật từng cảnh: xếp hàng phía máy chủ, tạo lần lượt ở nền,
  đóng app không làm mất tiến trình; cảnh chưa có clip ghi rõ trạng thái dự
  phòng (chuyển ảnh/zoom khung), không gọi là chuyển động.
- 10 giọng đọc Muse (5 tiếng Việt + 5 tiếng Nhật): nghe thử, thu từng cảnh
  hoặc hàng loạt, thời lượng cảnh khớp theo tiếng thật.
- Xem trước có nhạc nền và phụ đề Việt trên – Nhật dưới; xuất MP4 (trên
  iPhone kèm nút Lưu/Chia sẻ), SRT song ngữ/Việt/Nhật, kịch bản, storyboard,
  gói prompt JSON, gói CapCut, caption + hashtag.

## Cấu trúc

```text
client/src/     Giao diện React (App.tsx, exportVideo.ts, lib.ts, theme.css)
server/src/     Server actions (actions.ts), schema Drizzle (schema.ts),
                handler đặc quyền phía host (privileged.ts)
drizzle/        Migration SQL của cơ sở dữ liệu
space.json      Metadata của Muse Space
```

## Dữ liệu không nằm trong repo

Repo chỉ chứa mã nguồn. Dữ liệu người dùng và file sinh ra khi chạy app không
được đưa lên GitHub: `app.db*` (dự án/cảnh), `blobs/` (ảnh, clip, giọng đọc),
`clip-refs/`, `audits/`, thư mục build (`client/dist*`, `server/dist/`,
`.space-build*`), `node_modules/`, `bun.lock` (chứa đường dẫn máy cục bộ) và
các file ghi chép nội bộ (`DATA-PLAN.md`, `AGENTS.md`). Xem `.gitignore`.

## Phụ thuộc

`package.json` tham chiếu `@hatch/space-sdk` và một bản đóng gói `lucide-react`
bằng đường dẫn cục bộ của môi trường Muse; các phụ thuộc còn lại (React,
TanStack Query, Drizzle ORM, Recharts, Zod, Tailwind CSS) lấy từ npm. Vì vậy
repo này là bản lưu mã nguồn của Space, không phải gói cài đặt độc lập ngoài
Muse.
