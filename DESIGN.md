# DESIGN.md — JAHOVER Design System & Visual Architecture

> **Mã dự án:** `JAHOVER` *(đã chốt chính thức ở Gate 3; phụ đề hiển thị: `JAHOVER · Từ điển & Ngữ pháp Nhật–Việt`)*  
> **Task:** `T001` → `T003` (Gate 3 — Thiết kế UI/UX đã duyệt)  
> **Nguồn tham chiếu bắt buộc:** `docs/SRS_JAHOVER.docx` (v1.1)  
> **Nền tảng:** Chrome Desktop Extension (Manifest V3) — Shadow DOM overlays, Chrome Side Panel, Extension Pages  
> **Trạng thái:** Đã duyệt Gate 3 (`T003`) — Khóa thiết kế chính thức, sẵn sàng cho `M0` (`T004`)

---

## 1. Giải mã Sản phẩm, Bề mặt & Chân dung Người dùng

### 1.1 Bề mặt giao diện & Chế độ hiển thị (Surface Modes)
`JAHOVER` không phải một trang marketing; đây là **công cụ đọc hiểu và học ngôn ngữ tần suất cao** chạy đè lên hàng nghìn website bên thứ ba (NHK News Web Easy, Wikipedia tiếng Nhật, Qiita, Syosetsu chữ dọc...). Do đó, hệ thống kết hợp hai chế độ bề mặt:

| Bề mặt | Chế độ | Vai trò cốt lõi | Ràng buộc kỹ thuật từ SRS |
| :--- | :--- | :--- | :--- |
| **Popup Hover & Ngăn Kanji** | `Read` + `Operate` | Tra từ & bóc tách chữ Hán tức thì trên trang đang đọc | Chạy trong **Shadow DOM**, CSS cô lập 2 chiều (`NFR-05`), không cướp focus trang, đóng bằng `Esc`, không tràn viền (`FR-08`), hover p95 `< 50 ms` (`NFR-01`) |
| **Thanh bôi đen & Dịch nhanh** | `Operate` | Kích hoạt dịch nhanh hoặc mở Side Panel ngữ pháp | Chỉ hiện khi có ký tự Nhật, chặn `> 500` ký tự (`FR-12`), gọi `sidePanel.open()` đồng bộ ngay khi bấm (`FR-14`) |
| **Side Panel Ngữ pháp** | `Read` | Đọc phân tích câu sâu theo cột dọc hẹp | Đọc tốt ở bề rộng tối thiểu **`320px`** (`Chương 4`), đủ trạng thái tải/lỗi/trống/cache, đầu ra AI chỉ vẽ dạng văn bản thuần (`NFR-06`) |
| **Trang Cài đặt & Nguồn/Giấy phép** | `Operate` | Cấu hình phím, tên miền, nguồn AI, quản lý dữ liệu, ghi công | Form có nhãn rõ, báo lỗi ngay tại ô, khóa API chỉ lưu cục bộ (`FR-22..25`, `FR-03`) |
| **Trang Sổ từ (Notebook)** | `Operate` | Tìm kiếm, lọc, xóa hàng loạt, xuất CSV cho Anki | Điều hướng bàn phím, xác nhận khi xóa nhiều (`FR-19..21`) |

### 1.2 Ấn tượng cảm xúc trong 3 giây đầu
**“Độ chính xác tĩnh lặng của từ điển Nhật in ấn hiện đại”** (*Calm Japanese Lexicon Precision*): rõ nét như bản in từ điển song ngữ Iwanami/Sanseido, gọn gàng và sắc bén như công cụ năng suất Linear/Raycast. Ấm mắt khi đọc hàng giờ, không bao giờ gây chói hay tranh chấp thị giác với nội dung trang web phía sau.

---

## 2. Đề xuất 3 Hướng Thẩm mỹ & Chọn Hướng Chính thức

### Hướng A (ĐƯỢC CHỌN ⭐): **Sumi & Washi Lexicon** (*Biên tập Từ điển Nhật hiện đại — Iwanami × Linear*)
- **Di sản thiết kế:** Kết hợp mỹ học sách từ điển Nhật (giấy *Washi* trắng ấm, mực *Sumi* than sâu, dấu triện đỏ son *Shu-iro* tiết chế cho Hán–Việt, chàm *Ai-iro* cho tương tác) với bố cục đường kẻ `1px` sắc nét của công cụ hiện đại.
- **Kiểu chữ:** Tiếng Việt rõ dấu (`Be Vietnam Pro` / `Segoe UI` / `system-ui`) + chữ Nhật đúng biến thể tự dạng Nhật (`lang="ja"`, `Hiragino Sans` / `Yu Gothic UI` / `Noto Sans JP`) + Kanji khổ lớn dùng nét có chân (`Noto Serif JP` / `Yu Mincho`) tạo độ trang trọng cho từng chữ Hán + Monospace (`tabular-nums`) cho số nét, phím tắt và bộ đếm.
- **Bố cục đặc trưng:** Phân tầng bằng **tỷ lệ chữ + đường kẻ `1px` + khoảng trắng nhịp `4px`**, chỉ dùng khối nổi cho container tương tác độc lập. Hoàn toàn không có gradient trang trí hay thẻ lồng thẻ.
- **Lý do chọn:**
  1. Đọc lâu không mỏi mắt (nền giấy ấm `#FAF8F5` ở chế độ sáng và than ấm `#141413` ở chế độ tối, tránh độ chói gắt `#FFFFFF`/`#000000`).
  2. Tách biệt trực quan ngay lập tức giữa **Từ Nhật (`lang="ja"`)**, **Âm Hán–Việt (dấu ấn màu son tiết chế)**, **Nghĩa Việt (`dịch máy` / `EN`)**, và **Các vai trò ngữ pháp** trong khung hẹp `320px`.
  3. Khi nổi trên web nền sáng hay nền tối đều giữ được ranh giới sắc nét nhờ viền `1px` + bóng đổ đa lớp độ mờ thấp.

### Hướng B (Loại): **Tactical Slate Terminal** (*Bảng điều khiển kỹ thuật — VS Code / Raycast*)
- **Đặc trưng:** Tông xám xanh lạnh (`#0F172A` / `#F8FAFC`), nhấn xanh cyan, mật độ monospace dày.
- **Lý do loại:** Hợp với lập trình viên đọc Qiita nhưng tạo cảm giác lạnh và cứng với người học N5–N3 hoặc người đọc báo/truyện Nhật dài; tông nền xám-xanh lạnh kém dịu mắt hơn giấy ấm khi đọc văn bản dài.

### Hướng C (Loại): **Playful Flashcard Studio** (*Ứng dụng học gamification — Duolingo / Bunpro*)
- **Đặc trưng:** Bo góc lớn (`16px–24px`), thẻ màu pastel rực cho từng loại từ, hiệu ứng bật nảy lò xo.
- **Lý do loại:** Xung đột thẩm mỹ nặng khi nổi đè lên các trang tin tức/tài liệu nghiêm túc (NHK, Wikipedia, Qiita); chiếm nhiều diện tích dọc không cần thiết ở Side Panel `320px`; màu rực gây phân tán khi tra từ liên tục.

### Quy tắc chống mẫu AI rập khuôn (Anti-Slop Guardrails)
1. **Không** dùng nền gradient tím–xanh, bóng đổ loang đậm, hay hiệu ứng phát sáng neon.
2. **Không** bọc từng dòng thông tin bằng card lồng trong card; dùng đường kẻ `1px` (`--border-subtle`) và khoảng thở (`12px`–`24px`).
3. **Không** tô màu sặc sỡ vô nghĩa; mỗi màu nhấn chỉ mang **đúng 1 vai trò ngữ nghĩa** (Chàm = hành động chính, Son = Hán–Việt/Kanji, Vàng hổ phách = nhãn dịch máy/cảnh báo AI, Đỏ = lỗi/xóa, Xanh lục = đã lưu/kết nối).

---

## 3. Hệ thống Token Màu sắc (Sáng / Tối — Đạt chuẩn WCAG 2.1 AA)

### 3.1 Quy ước áp dụng Theme
- Mặc định theo hệ điều hành (`@media (prefers-color-scheme: dark)`), có thể ghi đè qua thuộc tính `data-theme="light" | "dark"` trên `:host` (Shadow DOM) hoặc `<html>` (Side Panel, Options, Notebook).
- Mọi component chỉ được dùng **biến ngữ nghĩa** (`--bg-*`, `--text-*`, `--border-*`, `--accent-*`, `--seal-*`, `--status-*`), cấm hardcode mã hex trong file `.tsx`.

### 3.2 Khai báo CSS Custom Properties (Chuẩn cho Shadow DOM & Tailwind CSS v4)

```css
/* ==========================================================================
   JAHOVER Design Tokens — Sumi & Washi Lexicon (Light Default)
   Áp dụng trên :root (Extension Pages / Side Panel) và :host (Shadow DOM)
   ========================================================================== */
:root,
:host {
  color-scheme: light;

  /* 1. Canvas & Surfaces */
  --bg-canvas: #FAF8F5;        /* Nền trang chính (giấy Washi ấm) */
  --bg-surface-1: #FFFFFF;     /* Bề mặt nổi: Popup, Card, Input, Panel block */
  --bg-surface-2: #F2EFE9;     /* Nền phụ: Hover row, Chip trung tính, Header bảng */
  --bg-surface-3: #E6E1D8;     /* Trạng thái Active/Pressed, Scrollbar thumb */
  --bg-overlay: rgba(26, 25, 24, 0.42); /* Lớp phủ hộp thoại xác nhận */

  /* 2. Foreground Ink */
  --text-primary: #1A1918;     /* Mực Sumi: Từ Nhật, tiêu đề, nội dung chính */
  --text-secondary: #4A4742;   /* Nghĩa phụ, giải thích ngữ pháp, nhãn mục */
  --text-muted: #635E57;       /* Metadata, phím tắt, placeholder, thời gian */

  /* 3. Borders & Dividers */
  --border-subtle: #E5E0D8;    /* Đường phân cách 1px nội bộ */
  --border-default: #857E74;   /* Viền Input/Select/Button (đạt >= 3:1 WCAG 1.4.11) */
  --border-popover: #D4CEC4;   /* Viền ngoài 1px cho Popup Shadow DOM */
  --border-focus: #1D4E89;     /* Vòng focus bàn phím 2px */

  /* 4. Primary Accent (Ai-iro — Chàm Nhật) */
  --accent-primary: #1D4E89;
  --accent-hover: #163D6B;
  --accent-active: #112F54;
  --accent-fg: #FFFFFF;
  --accent-subtle: #EBF2FA;
  --accent-subtle-fg: #163D6B;
  --accent-border: #B8CFE8;

  /* 5. Kanji / Hán–Việt Seal Accent (Shu-iro — Son triện) */
  --seal-fg: #9E2F1E;
  --seal-subtle: #FCEEEB;
  --seal-border: #EBC3BC;

  /* 6. Semantic Status Tokens */
  --status-success-fg: #165B37;
  --status-success-bg: #E8F5EE;
  --status-success-border: #B3DEC6;

  --status-warning-fg: #7A470A;
  --status-warning-bg: #FEF6E4;
  --status-warning-border: #EED08E;

  --status-danger-fg: #A12323;
  --status-danger-bg: #FDECEC;
  --status-danger-border: #F2B8B8;

  --status-info-fg: #1D4E89;
  --status-info-bg: #EBF2FA;
  --status-info-border: #B8CFE8;

  /* 7. Grammar Chunk Role Tokens (Side Panel chunks[]) */
  --chunk-topic-fg: #163D6B;
  --chunk-topic-bg: #EBF2FA;
  --chunk-predicate-fg: #8C2D19;
  --chunk-predicate-bg: #FCEEEB;
  --chunk-particle-fg: #643785;
  --chunk-particle-bg: #F3ECFA;
  --chunk-modifier-fg: #165743;
  --chunk-modifier-bg: #E7F5F0;

  /* 8. Elevation Shadows */
  --shadow-popover: 0 2px 6px rgba(26, 25, 24, 0.08), 0 12px 28px rgba(26, 25, 24, 0.14);
  --shadow-floating-bar: 0 2px 4px rgba(26, 25, 24, 0.10), 0 8px 20px rgba(26, 25, 24, 0.16);
  --shadow-modal: 0 8px 24px rgba(26, 25, 24, 0.18), 0 20px 48px rgba(26, 25, 24, 0.22);
}

/* ==========================================================================
   Dark Mode — Urushi Night Ink
   ========================================================================== */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]),
  :host(:not([data-theme="light"])) {
    color-scheme: dark;

    --bg-canvas: #141413;
    --bg-surface-1: #1D1C1A;
    --bg-surface-2: #272623;
    --bg-surface-3: #33312D;
    --bg-overlay: rgba(0, 0, 0, 0.68);

    --text-primary: #F3F1EC;
    --text-secondary: #C7C2B8;
    --text-muted: #A39D93;

    --border-subtle: #2E2C28;
    --border-default: #757067;
    --border-popover: #3D3A34;
    --border-focus: #72B8FF;

    --accent-primary: #72B8FF;
    --accent-hover: #94CAFF;
    --accent-active: #56A4F5;
    --accent-fg: #0D1926;
    --accent-subtle: #182A40;
    --accent-subtle-fg: #8EC8FF;
    --accent-border: #2C4B70;

    --seal-fg: #F59B8A;
    --seal-subtle: #361E1A;
    --seal-border: #66362E;

    --status-success-fg: #7CE0A8;
    --status-success-bg: #142E20;
    --status-success-border: #24543B;

    --status-warning-fg: #F5CA69;
    --status-warning-bg: #33260F;
    --status-warning-border: #61481B;

    --status-danger-fg: #FA9B9B;
    --status-danger-bg: #361818;
    --status-danger-border: #692C2C;

    --status-info-fg: #8EC8FF;
    --status-info-bg: #182A40;
    --status-info-border: #2C4B70;

    --chunk-topic-fg: #8EC8FF;
    --chunk-topic-bg: #182A40;
    --chunk-predicate-fg: #F59B8A;
    --chunk-predicate-bg: #361E1A;
    --chunk-particle-fg: #D4A8F8;
    --chunk-particle-bg: #2C1D3B;
    --chunk-modifier-fg: #7AE0C0;
    --chunk-modifier-bg: #153028;

    --shadow-popover: 0 2px 8px rgba(0, 0, 0, 0.35), 0 14px 32px rgba(0, 0, 0, 0.55);
    --shadow-floating-bar: 0 2px 6px rgba(0, 0, 0, 0.40), 0 8px 22px rgba(0, 0, 0, 0.55);
    --shadow-modal: 0 10px 28px rgba(0, 0, 0, 0.50), 0 24px 56px rgba(0, 0, 0, 0.70);
  }
}

/* Cho phép bật tường minh dark theme bằng data-theme="dark" (hữu ích cho T002 preview & Cài đặt) */
:root[data-theme="dark"],
:host([data-theme="dark"]) {
  color-scheme: dark;
  --bg-canvas: #141413;
  --bg-surface-1: #1D1C1A;
  --bg-surface-2: #272623;
  --bg-surface-3: #33312D;
  --bg-overlay: rgba(0, 0, 0, 0.68);
  --text-primary: #F3F1EC;
  --text-secondary: #C7C2B8;
  --text-muted: #A39D93;
  --border-subtle: #2E2C28;
  --border-default: #757067;
  --border-popover: #3D3A34;
  --border-focus: #72B8FF;
  --accent-primary: #72B8FF;
  --accent-hover: #94CAFF;
  --accent-active: #56A4F5;
  --accent-fg: #0D1926;
  --accent-subtle: #182A40;
  --accent-subtle-fg: #8EC8FF;
  --accent-border: #2C4B70;
  --seal-fg: #F59B8A;
  --seal-subtle: #361E1A;
  --seal-border: #66362E;
  --status-success-fg: #7CE0A8;
  --status-success-bg: #142E20;
  --status-success-border: #24543B;
  --status-warning-fg: #F5CA69;
  --status-warning-bg: #33260F;
  --status-warning-border: #61481B;
  --status-danger-fg: #FA9B9B;
  --status-danger-bg: #361818;
  --status-danger-border: #692C2C;
  --status-info-fg: #8EC8FF;
  --status-info-bg: #182A40;
  --status-info-border: #2C4B70;
  --chunk-topic-fg: #8EC8FF;
  --chunk-topic-bg: #182A40;
  --chunk-predicate-fg: #F59B8A;
  --chunk-predicate-bg: #361E1A;
  --chunk-particle-fg: #D4A8F8;
  --chunk-particle-bg: #2C1D3B;
  --chunk-modifier-fg: #7AE0C0;
  --chunk-modifier-bg: #153028;
  --shadow-popover: 0 2px 8px rgba(0, 0, 0, 0.35), 0 14px 32px rgba(0, 0, 0, 0.55);
  --shadow-floating-bar: 0 2px 6px rgba(0, 0, 0, 0.40), 0 8px 22px rgba(0, 0, 0, 0.55);
  --shadow-modal: 0 10px 28px rgba(0, 0, 0, 0.50), 0 24px 56px rgba(0, 0, 0, 0.70);
}
```

### 3.3 Bảng Kiểm chứng Tương phản WCAG 2.1 AA (Đã tính toán chính xác)

Yêu cầu chuẩn: Văn bản thường `>= 4.5:1` (`AA`), thành phần UI/viền input `>= 3.0:1` (`WCAG 1.4.11`).

| Cặp Token (Foreground trên Background) | Chế độ Sáng (Tỷ lệ) | Chế độ Tối (Tỷ lệ) | Chuẩn yêu cầu | Kết quả |
| :--- | :--- | :--- | :--- | :--- |
| `--text-primary` / `--bg-canvas` | `#1A1918` / `#FAF8F5` (**16.56:1**) | `#F3F1EC` / `#141413` (**16.33:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--text-primary` / `--bg-surface-1` | `#1A1918` / `#FFFFFF` (**17.56:1**) | `#F3F1EC` / `#1D1C1A` (**15.09:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--text-primary` / `--bg-surface-2` | `#1A1918` / `#F2EFE9` (**15.30:1**) | `#F3F1EC` / `#272623` (**13.41:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--text-secondary` / `--bg-surface-1` | `#4A4742` / `#FFFFFF` (**9.25:1**) | `#C7C2B8` / `#1D1C1A` (**9.60:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--text-secondary` / `--bg-surface-2` | `#4A4742` / `#F2EFE9` (**8.06:1**) | `#C7C2B8` / `#272623` (**8.53:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--text-muted` / `--bg-canvas` | `#635E57` / `#FAF8F5` (**6.06:1**) | `#A39D93` / `#141413` (**6.85:1**) | `>= 4.5:1` | **Đạt AA+** |
| `--text-muted` / `--bg-surface-2` | `#635E57` / `#F2EFE9` (**5.60:1**) | `#A39D93` / `#272623` (**5.62:1**) | `>= 4.5:1` | **Đạt AA+** |
| `--border-default` / `--bg-surface-1` | `#857E74` / `#FFFFFF` (**4.01:1**) | `#757067` / `#1D1C1A` (**3.46:1**) | `>= 3.0:1` | **Đạt AA (UI)** |
| `--accent-fg` / `--accent-primary` | `#FFFFFF` / `#1D4E89` (**8.39:1**) | `#0D1926` / `#72B8FF` (**8.46:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--accent-primary` / `--bg-surface-1` | `#1D4E89` / `#FFFFFF` (**8.39:1**) | `#72B8FF` / `#1D1C1A` (**8.12:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--accent-subtle-fg` / `--accent-subtle` | `#163D6B` / `#EBF2FA` (**9.73:1**) | `#8EC8FF` / `#182A40` (**8.21:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--seal-fg` / `--seal-subtle` | `#9E2F1E` / `#FCEEEB` (**6.45:1**) | `#F59B8A` / `#361E1A` (**7.32:1**) | `>= 4.5:1` | **Đạt AA+** |
| `--status-success-fg` / `bg` | `#165B37` / `#E8F5EE` (**7.24:1**) | `#7CE0A8` / `#142E20` (**9.08:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--status-warning-fg` / `bg` | `#7A470A` / `#FEF6E4` (**7.14:1**) | `#F5CA69` / `#33260F` (**9.50:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--status-danger-fg` / `bg` | `#A12323` / `#FDECEC` (**6.61:1**) | `#FA9B9B` / `#361818` (**7.86:1**) | `>= 4.5:1` | **Đạt AA+** |
| `--chunk-particle-fg` / `bg` | `#643785` / `#F3ECFA` (**7.49:1**) | `#D4A8F8` / `#2C1D3B` (**7.99:1**) | `>= 4.5:1` | **Đạt AAA** |
| `--chunk-modifier-fg` / `bg` | `#165743` / `#E7F5F0` (**7.55:1**) | `#7AE0C0` / `#153028` (**8.92:1**) | `>= 4.5:1` | **Đạt AAA** |

### 3.4 Ánh xạ sang Tailwind CSS v4 (`@theme`)
Trong giai đoạn khởi tạo (`T004`), khai báo trong CSS chính của Tailwind v4:
```css
@theme inline {
  --color-canvas: var(--bg-canvas);
  --color-surface-1: var(--bg-surface-1);
  --color-surface-2: var(--bg-surface-2);
  --color-surface-3: var(--bg-surface-3);
  --color-ink-primary: var(--text-primary);
  --color-ink-secondary: var(--text-secondary);
  --color-ink-muted: var(--text-muted);
  --color-line-subtle: var(--border-subtle);
  --color-line-default: var(--border-default);
  --color-accent: var(--accent-primary);
  --color-accent-hover: var(--accent-hover);
  --color-accent-fg: var(--accent-fg);
  --color-accent-subtle: var(--accent-subtle);
  --color-seal: var(--seal-fg);
  --color-seal-subtle: var(--seal-subtle);
}
```

---

## 4. Kiến trúc Kiểu chữ (Typography — Tiếng Việt + Tiếng Nhật `lang="ja"`)

### 4.1 Nguyên tắc Zero-Remote-Font (Tuân thủ NFR-04, NFR-06, NFR-08)
- **Cấm tuyệt đối** tải font từ CDN ngoài (`fonts.googleapis.com`, v.v.) trong Extension (vi phạm chính sách tài nguyên từ xa `NFR-06`, hỏng khi offline `NFR-08`, và làm phình content script vượt `150 KB gzip` ở `NFR-04`).
- Sử dụng **font hệ thống bản địa chất lượng cao** cho cả Tiếng Việt có dấu và Tiếng Nhật.
- **Quy tắc bắt buộc `lang="ja"`:** Mọi chuỗi chứa chữ Nhật (từ gốc, Furigana, câu ví dụ, Kanji, mẫu ngữ pháp) **phải** đặt thuộc tính `lang="ja"` để Chrome chọn đúng tự dạng Nhật (tránh lỗi hiển thị nét Hán giản thể Trung Quốc trên các chữ như `直`, `骨`, `海`, `今`, `返`).

### 4.2 Bộ Font Stack
```css
:root,
:host {
  /* UI tiếng Việt: hỗ trợ đầy đủ dấu ghép tiếng Việt (ắ, ệ, ữ, ổ) rõ nét */
  --font-sans: "Be Vietnam Pro", "Segoe UI", -apple-system, BlinkMacSystemFont, "Inter", "Roboto", sans-serif;

  /* Văn bản tiếng Nhật (luôn đi kèm lang="ja") */
  --font-ja: "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif;

  /* Kanji khổ lớn trong Ngăn chi tiết Kanji */
  --font-ja-serif: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", "MS PMincho", serif;

  /* Phím tắt, mã lỗi, URL, số liệu kỹ thuật */
  --font-mono: "JetBrains Mono", "Cascadia Mono", ui-monospace, SFMono-Regular, Consolas, monospace;
}
```

### 4.3 Thang chữ chuẩn (Modular Scale)

| Token | Cỡ chữ | Line-height | Tracking | Dùng cho |
| :--- | :--- | :--- | :--- | :--- |
| `--text-ruby` | `11px` (`0.6875rem`) | `1.2` | `0.02em` | Furigana (`<rt>`), badge siêu nhỏ (`EN`, `dịch máy`, `N3`) |
| `--text-xs` | `12px` (`0.75rem`) | `1.45` | `0.01em` | Metadata, chuỗi chia thể động từ, URL nguồn, phím tắt, nhãn phụ |
| `--text-sm` | `13px` (`0.8125rem`) | `1.5` | `0` | Nghĩa từ trong Hover Popup, nội dung Side Panel `320px`, ô bảng Sổ từ |
| `--text-base` | `14px` (`0.875rem`) | `1.6` | `0` | Nội dung chính Options/Notebook, bản dịch tự nhiên trong Side Panel |
| `--text-lg` | `16px` (`1rem`) | `1.4` | `-0.01em` | Câu gốc tiếng Nhật trong Side Panel, tiêu đề mục cài đặt |
| `--text-headword` | `20px` (`1.25rem`) | `1.25` | `0` | Từ gốc tiếng Nhật (`lang="ja"`) trong Hover Popup (trọng lượng `600`) |
| `--text-page-title` | `22px` (`1.375rem`) | `1.25` | `-0.02em` | Tiêu đề trang Cài đặt & Sổ từ (trọng lượng `700`) |
| `--text-kanji-hero` | `48px` (`3rem`) | `1.1` | `0` | Chữ Kanji đơn lớn trong Ngăn chi tiết Kanji (`--font-ja-serif`, `500`) |

- **Quy tắc số học:** Bắt buộc áp dụng `font-variant-numeric: tabular-nums;` cho mọi con số: số nét Kanji (`9 nét`), bộ đếm ký tự (`142/500`), tiến độ nạp từ điển (`68%`), số lượng từ đã lưu, ngày giờ.
- **Quy tắc Ruby / Furigana:**
  ```css
  ruby { ruby-align: center; }
  rt {
    font-family: var(--font-ja);
    font-size: var(--text-ruby);
    color: var(--text-muted);
    font-weight: 400;
    user-select: none;
  }
  ```

---

## 5. Nhịp Không gian, Bo góc & Cô lập Shadow DOM

### 5.1 Thang khoảng cách (Hệ `4px` chặt chẽ)
`4px` · `8px` · `12px` · `16px` · `20px` · `24px` · `32px` · `48px`. Không dùng giá trị lẻ (`7px`, `13px`, `19px`).

### 5.2 Thang bo góc & Luật Đồng tâm (Concentric Radius)
- `--radius-xs: 4px` (badge nhỏ, phím tắt `<kbd>`, thẻ trợ từ)
- `--radius-sm: 6px` (nút nhỏ, ô input, mục chọn trong danh sách)
- `--radius-md: 10px` (thẻ thông báo, thanh nổi bôi đen, ô Kanji)
- `--radius-lg: 12px` (khung ngoài Popup Hover, hộp thoại xác nhận)
- `--radius-full: 9999px` (công tắc bật/tắt, chấm trạng thái)
- **Luật đồng tâm:** Phần tử nằm trong container bo `12px` có padding `8px` → bo góc con = `max(4px, 12px - 8px) = 4px` (hoặc `6px` khi padding `6px`).

### 5.3 Hợp đồng Cô lập Shadow DOM (Dành cho `entrypoints/content`)
1. Host container của Extension gắn vào `document.documentElement` với `z-index: 2147483647`, `position: fixed; inset: 0; pointer-events: none;`.
2. Root bên trong Shadow DOM áp dụng:
   ```css
   :host {
     all: initial;
     font-family: var(--font-sans);
     font-size: 14px;
     line-height: 1.5;
     color: var(--text-primary);
     -webkit-font-smoothing: antialiased;
   }
   *, *::before, *::after { box-sizing: border-box; }
   ```
3. Chỉ bản thân Popup / Floating Bar có `pointer-events: auto;`.
4. **Không cướp focus:** Popup hover khi mới hiện **không** gọi `.focus()` làm mất vùng chọn hay vị trí cuộn của trang web. Chỉ khi người dùng ghim (Pin) hoặc nhấn `Tab` vào Popup thì bàn phím mới đi vào các nút bên trong; nhấn `Esc` luôn đóng Popup và trả quyền kiểm soát về trang.
5. **Chống tràn viền (Viewport Clamping):** Popup luôn giữ khoảng đệm tối thiểu `8px` với cả 4 mép viewport; ưu tiên đặt dưới/phải chữ đang trỏ, tự lật lên trên hoặc sang trái khi chạm mép (đặc biệt hỗ trợ văn bản chữ dọc `writing-mode: vertical-rl` đặt popup bên trái/phải cột chữ thay vì che cột đang đọc).

---

## 6. Hệ thống Chuyển động (Motion Contract)

### 6.1 Token Chuyển động
```css
:root,
:host {
  --duration-instant: 0ms;
  --duration-fast: 120ms;
  --duration-normal: 180ms;
  --duration-slow: 260ms;

  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
}
```

### 6.2 Quy tắc chuyển động theo từng tương tác
- **Chỉ animate thuộc tính GPU composite (`transform`, `opacity`)**; cấm animate `width`, `height`, `top`, `left`, `box-shadow`.
- **Luật tần suất cao (`NFR-01 < 50 ms`):**
  - Khi Popup Hover **mới mở lần đầu**: hiện trong `120ms` (`opacity: 0 → 1`, `transform: translateY(4px) → translateY(0)`).
  - Khi người dùng **di chuột liên tục từ từ này sang từ khác** lúc popup đang mở: **cập nhật nội dung tức thì (`0ms`)**, không chạy hiệu ứng ẩn rồi hiện lại để tránh nhấp nháy gây mỏi mắt.
- **Chuyển vào Ngăn chi tiết Kanji:** Trượt ngang nhẹ `160ms` (`translateX(8px) → 0`, `opacity: 0 → 1`).
- **Thanh nổi bôi đen:** Hiện `120ms` (`scale(0.97) → 1`, `opacity: 0 → 1`).
- **Nút bấm (`active`):** Phản hồi nhấn `scale(0.98)` trong `80ms`.
- **Skeleton Loading (Side Panel):** Hiệu ứng pulse nhẹ `opacity: 0.45 ↔ 0.85` chu kỳ `1.4s` (không dùng vệt sáng gradient chói).

### 6.3 Tôn trọng `prefers-reduced-motion` (Bắt buộc — `NFR-09`)
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```
Khi người dùng bật giảm chuyển động, mọi popup/ngăn vẫn chuyển trạng thái rõ ràng qua `opacity` tức thì, không dịch chuyển không gian (`translate`/`scale`).

---

## 7. Thư viện Component Nguyên tử (Primitives) & Trạng thái

### 7.1 Nút bấm (Buttons)
| Biến thể | Chiều cao | Padding ngang | Giao diện |
| :--- | :--- | :--- | :--- |
| **Primary** | `36px` (`sm: 28px`) | `14px` (`sm: 10px`) | Nền `--accent-primary`, chữ `--accent-fg`, hover `--accent-hover` |
| **Secondary** | `36px` (`sm: 28px`) | `12px` (`sm: 10px`) | Nền `--bg-surface-1`, viền `1px --border-default`, chữ `--text-primary`, hover `--bg-surface-2` |
| **Ghost / Icon** | `32px` (`sm: 28px`) | `6px` (vuông) | Nền trong suốt, icon `--text-secondary`, hover `--bg-surface-2` + chữ `--text-primary` |
| **Danger** | `36px` (`sm: 28px`) | `14px` | Nền `--status-danger-bg`, viền `1px --status-danger-border`, chữ `--status-danger-fg` |

- **Focus-visible (bắt buộc cho mọi phần tử tương tác):** `outline: 2px solid var(--border-focus); outline-offset: 2px;`.
- **Disabled:** `opacity: 0.48; cursor: not-allowed; pointer-events: none;`.

### 7.2 Nhãn & Huy hiệu Ngữ nghĩa (Badges — Phục vụ trực tiếp SRS)
| Nhãn | Token sử dụng | Quy tắc hiển thị theo SRS |
| :--- | :--- | :--- |
| `dịch máy` | `--status-warning-fg` / `--status-warning-bg` | Bắt buộc gắn cạnh nghĩa tiếng Việt của từ & Kanji (`FR-07`, `FR-10`) |
| `EN` | `--status-info-fg` / `--status-info-bg` | Hiện khi mục từ chưa có nghĩa tiếng Việt (`FR-07`) |
| `HÁN–VIỆT` (vd: `THỰC`) | `--seal-fg` / `--seal-subtle` + viền `--seal-border` | Chữ IN HOA, tracking `0.04em`, font weight `600` (`FR-10`) |
| `N5`..`N1 (tham khảo)` | `--text-secondary` trên `--bg-surface-2`, viền `--border-subtle` | Luôn ghi chú `"tham khảo"` trong tooltip hoặc phụ đề; thiếu dữ liệu thì ẩn hẳn, không đoán (`FR-11`) |
| `Từ cache` | `--status-success-fg` / `--status-success-bg` | Hiện ở header Side Panel khi câu trả về từ `grammar_cache` (`FR-16`) |
| `AI có thể sai` | `--text-muted` + icon thông tin nhẹ | Dòng chân trang cố định dưới mọi kết quả phân tích ngữ pháp (`FR-15`) |

### 7.3 Bảng Trạng thái Lỗi chuẩn (Khớp 100% 7 mã lỗi ở Chương 7 SRS)

Mọi thông báo lỗi dùng Banner viền trái `3px` + nền mềm (`--status-danger-bg` hoặc `--status-warning-bg`), luôn đi kèm **1 hành động tiếp theo rõ ràng**:

| Mã lỗi SRS | Mức độ | Thông điệp tiếng Việt gợi ý | Hành động tiếp theo (CTA) |
| :--- | :--- | :--- | :--- |
| `DICT_NOT_READY` | Warning | `Từ điển đang được nạp lần đầu (42%)…` | Thanh tiến trình + tự cập nhật khi xong (`FR-01`) |
| `TEXT_TOO_LONG` | Warning | `Đoạn chọn quá dài (642/500 ký tự). Hãy chọn câu ngắn hơn.` | Đóng / Chọn lại (`FR-12`) |
| `NO_API_KEY` | Warning | `Chưa cấu hình nguồn AI để phân tích ngữ pháp.` | Nút `[Mở Cài đặt AI]` (`FR-18`, `FR-23`) |
| `RATE_LIMITED` | Warning | `Nguồn AI đang tạm hết hạn mức (429). Vui lòng thử lại sau ít phút hoặc đổi model.` | Nút `[Thử lại]` + `[Đổi nguồn AI]` (`FR-18`) |
| `NETWORK` | Danger | `Không kết nối được tới dịch vụ AI. Kiểm tra mạng hoặc trạng thái Ollama.` | Nút `[Thử lại]` + link hướng dẫn `OLLAMA_ORIGINS` |
| `BAD_AI_OUTPUT` | Warning | `AI trả kết quả không đúng cấu trúc chuẩn. Đang hiển thị bản văn bản thô.` | Khối văn bản thuần (plain text) + nút `[Thử phân tích lại]` (`FR-18`) |
| `ABORTED` | Info (nhẹ) | `Đã hủy yêu cầu phân tích.` | Trở về trạng thái sẵn sàng hoặc hiện kết quả câu mới (`FR-17`) |

---

## 8. Bản thiết kế Chi tiết Từng Bề mặt (Visual Hierarchy Blueprint)

### 8.1 Bề mặt 1: Popup Hover (Shadow DOM — `FR-04..09`)
- **Kích thước:** Rộng `320px–360px` (tối đa `min(360px, calc(100vw - 16px))`), cao tối đa `420px` (cuộn dọc mượt ở phần thân, giữ cố định thanh tiêu đề trên cùng).
- **Phân cấp thị giác:**
  1. **Thanh công cụ siêu gọn (Top chrome, cao `32px`, nền `--bg-surface-2`, đường kẻ dưới `1px`):**
     - Trái: Tên sản phẩm mờ hoặc ngữ cảnh `3 kết quả khớp` (`tabular-nums`).
     - Phải: Nút **Ghim (`Pin`)** để giữ popup đứng yên khi bấm sâu vào chữ Kanji (`FR-08`) + Nút **Đóng (`×`, tooltip `Esc`)**.
  2. **Mỏ neo chính — Danh sách mục từ (tối đa 5 mục, ngăn cách bằng `1px --border-subtle`):**
     - **Hàng đầu mục:**
       - Từ gốc tiếng Nhật (`20px`, `600`, `lang="ja"`): **mỗi chữ Kanji có gạch chân chấm nhẹ khi hover** (`border-bottom: 1px dotted var(--seal-fg)`) báo hiệu có thể bấm mở Ngăn Kanji.
       - Cách đọc Kana (`13px`, `--text-secondary`, `lang="ja"`).
       - Nhóm nút hành động phải: `[Loa phát âm]` *(ẩn hoàn toàn nếu máy không có giọng `ja-JP`, theo `FR-09`)* + `[Lưu từ]` (đổi icon sang dấu tích `--status-success-fg` khi đã lưu / cập nhật ngữ cảnh theo `FR-19`).
     - **Chuỗi khôi phục thể (nếu là động từ/tính từ chia thể):**
       - Dòng chip nhỏ `12px`: `食べられなかった` → `thể khả năng` → `phủ định` → `quá khứ` → `食べる`.
     - **Hàng nhãn loại từ & cấp độ:** Loại từ (`Động từ nhóm II`) + badge `N5 (tham khảo)` (nếu có).
     - **Danh sách nghĩa đánh số (`1.`, `2.`):**
       - Nghĩa tiếng Việt kèm badge nhỏ `dịch máy` + nút nhỏ `[Xem EN]` (xem nghĩa gốc tiếng Anh để đối chiếu theo giảm thiểu rủi ro `R1`).
       - Nếu chưa có nghĩa Việt → hiện nghĩa tiếng Anh kèm badge `EN`.
- **Trạng thái đặc biệt:**
  - `DICT_NOT_READY`: Hiện thanh tiến trình nạp dữ liệu (`0–100%`) với thông báo nhẹ.
  - Không có kết quả khớp: Không hiện popup (hoặc chỉ hiện khi người dùng bật chế độ debug).

### 8.2 Bề mặt 2: Ngăn Chi tiết Kanji (Bên trong Popup Hover — `FR-10, FR-11`)
- Kích hoạt khi bấm vào bất kỳ chữ Kanji nào trong đầu mục Popup Hover (tự động bật trạng thái **Đã ghim** để chuột di chuyển không làm mất ngăn).
- **Cấu trúc từ trên xuống:**
  1. **Thanh điều hướng (`32px`):** Nút `[← Quay lại từ vựng]` + tiêu đề `Chi tiết Kanji` + nút đóng `×`.
  2. **Khối Hero Kanji (2 cột không đối xứng):**
     - **Trái (`72×72px`):** Ô vuông kẻ lưới chữ thập mờ (ô tập viết Nhật *genkōyōshi* siêu mảnh `1px dashed --border-subtle`) chứa chữ Kanji `48px` (`--font-ja-serif`, `lang="ja"`).
     - **Phải:**
       - **Âm Hán–Việt** nổi bật nhất (badge `--seal-subtle` + `--seal-fg`, vd: `THỰC` · `TỰ`).
       - Metadata gọn (`tabular-nums`): `9 nét` · `Lớp 2 (Jōyō)` · `N5 (tham khảo)` *(thiếu trường nào bỏ trống trường đó, không suy đoán)*.
       - Bộ thủ & thành phần: `Bộ 食` · `Thành phần: 人, 良`.
  3. **Khối Âm đọc & Nghĩa (ngăn bằng đường kẻ `1px`):**
     - `Âm On`: chip `ショク`, `ジキ` (`lang="ja"`).
     - `Âm Kun`: chip `た.べる`, `く.う` (`lang="ja"`).
     - `Nghĩa`: Nghĩa Việt (`dịch máy`) + dòng nghĩa EN phụ.
  4. **Khối Từ ghép thông dụng (tối đa 6 mục, lưới 2 cột hoặc danh sách gọn):**
     - Ví dụ: `食事` (`しょくじ`) — bữa ăn; `食堂` (`しょくどう`) — nhà ăn.

### 8.3 Bề mặt 3: Thanh bôi đen & Dịch nhanh (Shadow DOM — `FR-12, FR-13`)
- Chỉ xuất hiện phía trên/dưới vùng bôi đen khi chuỗi có chứa ký tự Nhật (Hiragana/Katakana/Kanji).
- **Trạng thái chuẩn (`<= 500` ký tự):**
  - Thanh nổi viên thuốc bo `10px`, nền `--bg-surface-1`, viền `1px --border-popover`, bóng `--shadow-floating-bar`, cao `36px`:
    - `[Dịch nhanh]` (Secondary gọn)
    - Đường phân cách dọc `1px`
    - `[Phân tích ngữ pháp ↗]` (Primary — kích hoạt `sidePanel.open()` ngay trong sự kiện click theo `FR-14`).
- **Trạng thái mở rộng kết quả Dịch nhanh:**
  - Hiện khung nhỏ bên dưới thanh nổi (rộng tối đa `340px`) hiển thị bản dịch tiếng Việt + nhãn nguồn (`Chrome Translator` hoặc `AI`), nút `[Phát âm]` và nút `[Phân tích ngữ pháp sâu hơn]`.
  - Nếu Chrome Translator API chưa sẵn sàng: hiện thông báo gọn + nút `[Dùng nguồn AI để dịch]` (**không bao giờ tự gửi câu ra ngoài** khi người dùng chưa bấm, theo `FR-13`).
- **Trạng thái vượt giới hạn (`> 500` ký tự):**
  - Hiện thanh cảnh báo nhỏ `--status-warning-bg`: `Quá giới hạn 500 ký tự (642/500)` (`TEXT_TOO_LONG`).

### 8.4 Bề mặt 4: Side Panel Ngữ pháp (Cột hẹp tối thiểu `320px` — `FR-14..18`, Chương 7.1)
- **Nguyên tắc vàng cho `320px`:** 100% bố cục 1 cột dọc, padding ngang `16px`, mọi phần tử flex/grid đều có `min-w-0` và `overflow-wrap: anywhere` để **tuyệt đối không phát sinh thanh cuộn ngang ở 320px**.
- **An toàn bảo mật (`NFR-06`):** Mọi chuỗi từ AI (`natural`, `literal`, `nuance`, `chunks`, `particles`, `patterns`) chỉ được render bằng text node React thuần — **cấm `dangerouslySetInnerHTML` hay markdown-to-HTML**.
- **Cấu trúc màn hình có dữ liệu:**
  1. **Sticky Header (`48px`):**
     - Tên `Phân tích ngữ pháp` + badge nguồn/trạng thái (`Gemini Flash` hoặc `Từ cache` hoặc `Ollama`).
     - Phải: nút `[Cài đặt]` (icon bánh răng) + nút `[Phân tích lại]` (nếu đang xem từ cache).
  2. **Khối Câu gốc:** Nền `--bg-surface-2`, bo `8px`, padding `12px`, chữ Nhật `16px` (`lang="ja"`, `line-height: 1.7`) + nút `[Phát âm]`.
  3. **Khối Hai bản dịch:**
     - **Dịch tự nhiên (`natural`):** Nổi bật nhất (`14px`, `--text-primary`, trọng lượng `500`), viền trái `3px solid var(--accent-primary)`.
     - **Dịch sát nghĩa (`literal`):** Nhẹ hơn (`13px`, `--text-secondary`), giúp người học thấy cấu trúc gốc của tiếng Nhật.
  4. **Khối Tách cụm từ (`chunks[]`):**
     - Hiển thị dạng flex-wrap các ô cụm từ nhỏ (`gap: 6px`): trên là `<ruby>` (`text` + `reading`, `lang="ja"`), dưới là nhãn `role` có mã màu mềm theo nhóm vai trò (`--chunk-topic-*`, `--chunk-predicate-*`, `--chunk-particle-*`, `--chunk-modifier-*`).
  5. **Khối Trợ từ (`particles[]`):**
     - Danh sách đường kẻ `1px`, mỗi hàng gồm chip trợ từ (`は`, `に`, `で` — `lang="ja"`, `600`, `--chunk-particle-fg`) bên trái và chức năng tiếng Việt bên phải.
  6. **Khối Mẫu ngữ pháp (`patterns[]`):**
     - Mỗi mẫu ngăn cách bằng đường kẻ `1px`: tên mẫu (`～わけにはいかない`, `lang="ja"`, `600`) + badge `jlpt` (nếu có) → nghĩa ngắn → giải thích cách dùng trong câu.
  7. **Khối Sắc thái (`nuance`) & Ghi chú AI:**
     - Đoạn văn phân tích sắc thái lịch sự/ngữ cảnh.
     - Chân trang cố định nhỏ (`12px`, `--text-muted`): *"Phân tích do AI tạo và có thể sai sót. Hãy đối chiếu với ngữ cảnh thực tế."*
- **Lịch sử câu (v0.2.0):** nút đồng hồ cạnh nút Cài đặt trên header `48px` (badge số câu, `tabular-nums`). Bấm vào đổi sang màn danh sách: nút `←` quay lại, ô tìm `h-8`, tối đa 50 câu gần nhất (2 dòng câu Nhật, 1 dòng bản dịch, ngày + model) và nút `✕` xóa từng mục. Bấm một mục mở lại kết quả từ cache (`Từ cache`, không gọi AI, vẫn bấm được *Phân tích lại*). Có câu mới từ trang thì tự quay về màn kết quả.
- **4 Trạng thái bắt buộc khác của Side Panel:**
  - **Trống (Empty):** Minh họa ký tự Nhật tối giản (không dùng ảnh lớn), tiêu đề `"Chọn một câu tiếng Nhật để phân tích"`, hướng dẫn 2 bước ngắn (Bôi đen trên trang → Bấm *Phân tích ngữ pháp*).
  - **Thông báo quyền riêng tư lần đầu (`FR-24`):** Hiện card xác nhận rõ trước lần gửi đầu tiên: nêu rõ **câu bôi đen sẽ gửi tới nhà cung cấp nào** (vd: Google Gemini), lưu ý **gói miễn phí có thể dùng dữ liệu để cải thiện model**, nút `[Đồng ý & Tiếp tục]` hoặc `[Đổi sang Ollama cục bộ]`.
  - **Đang tải (Loading):** Hiện ngay Câu gốc + Skeleton 3 khối mô phỏng cấu trúc kết quả + nút `[Hủy yêu cầu]` (`AbortController`, theo `FR-17`).
  - **Lỗi (Error):** Banner lỗi đúng 1 trong 7 mã lỗi bảng 7.3 + với `BAD_AI_OUTPUT` hiển thị khung `<pre>` văn bản thuần có wrap chữ.

### 8.5 Bề mặt 5: Trang Cài đặt & Nguồn/Giấy phép (`FR-03, FR-22..25`)
- **Bố cục:** Trang toàn màn hình trên nền `--bg-canvas`, vùng nội dung căn giữa `max-width: 760px`, padding `24px–32px`.
- **Điều hướng 4 nhóm rõ ràng (Sidebar trái trên desktop `>= 768px`, chuyển thành thanh Tab ngang trên màn hẹp):**
  1. **Kích hoạt & Hiển thị (`FR-22`, `FR-09`):**
     - Công tắc bật/tắt toàn cục; chọn phím giữ (`Shift` / `Alt` / `Ctrl` / `Không cần phím`); chọn giao diện (`Theo hệ thống` / `Sáng` / `Tối`).
     - Quản lý danh sách tên miền tắt extension (input thêm domain + nút xóa từng dòng).
     - Cảnh báo nhẹ nếu trình duyệt chưa có giọng đọc `ja-JP` (`FR-09`).
  2. **Nguồn AI & Dịch (`FR-23`, `FR-24`):**
     - Chọn Provider: `Google Gemini (Flash)` · `Groq` · `OpenRouter` · `Ollama (Cục bộ)`.
     - Form có nhãn `<label>` rõ ràng, báo lỗi validation ngay dưới ô (`aria-invalid="true"`).
     - Ô nhập API Key dạng mật khẩu (có nút hiện/ẩn) kèm dòng trạng thái bảo mật: *"Khóa chỉ lưu cục bộ trong `TRUSTED_CONTEXTS`, không bao giờ truyền vào trang web."*
     - Khi chọn **Ollama**: hiện khối hướng dẫn sao chép lệnh cấu hình `OLLAMA_ORIGINS` (`FR-23`).
     - Nút `[Kiểm tra kết nối]` với trạng thái loading → thành công (`--status-success-fg`) hoặc lỗi cụ thể.
  3. **Dữ liệu & Từ điển (`FR-01`, `FR-02`, `FR-25`):**
     - Trạng thái từ điển offline (phiên bản, số lượng mục `terms`/`kanji`, tiến trình nếu đang nạp).
     - 3 hành động xóa tách biệt (`FR-25`): `[Xóa cache ngữ pháp]`, `[Xóa toàn bộ sổ từ]`, `[Xóa API key]` — các hành động xóa dữ liệu lớn bắt buộc có hộp thoại xác nhận.
  4. **Nguồn dữ liệu, Giấy phép & Riêng tư (`FR-03`):**
     - Ghi công đầy đủ **EDRDG** (`JMdict`, `KANJIDIC2`, `KRADFILE`) với giấy phép **CC BY-SA 4.0**.
     - Ghi rõ quyết định T006: từ điển offline MVP không gắn nhãn JLPT để đảm bảo minh bạch giấy phép; nhãn JLPT (`tham khảo`) chỉ xuất hiện ở mẫu ngữ pháp do AI ước lượng trong Side Panel.
     - Tuyên bố rõ ràng: phần nghĩa tiếng Việt trong từ điển offline do **máy dịch (LLM) phái sinh theo CC BY-SA 4.0**.
     - Tóm tắt chính sách riêng tư: 0 telemetry, chỉ gửi câu khi người dùng bấm yêu cầu.

### 8.6 Bề mặt 6: Trang Sổ từ (`FR-19..21`)
- **Bố cục:** `max-width: 1040px` trên `--bg-canvas`, padding `24px`.
- **Thanh đầu trang:**
  - Tiêu đề `Sổ từ đã lưu` + bộ đếm tổng số mục (`128 từ`, `tabular-nums`).
  - Nút chính `[Xuất CSV cho Anki]` (kèm chú thích nhỏ UTF-8, an toàn công thức) và 2 nút phụ `[Sao lưu JSON]`, `[Nhập JSON]` (nhập gộp theo `term+reading`, tối đa 5 MB / 20.000 mục). Kết quả nhập hiện ở thanh `role="status"` ngay dưới header. URL nguồn luôn bị lược `?query` và `#hash`. Trang đồng bộ `data-theme` theo Cài đặt.
- **Thanh tìm kiếm & Thao tác hàng loạt:**
  - Ô tìm kiếm (phím tắt `/`, tìm theo chữ Nhật, cách đọc, nghĩa hoặc câu ngữ cảnh).
  - Khi tick chọn `>= 1` mục: hiện thanh tác vụ nổi nhẹ `Đã chọn 4 mục` + nút Danger `[Xóa các mục đã chọn]` (mở modal xác nhận trước khi xóa theo `FR-20`).
- **Bảng Sổ từ (dạng đường kẻ `1px` sạch, không dùng card chồng chéo):**
  - Cột: `[Checkbox]` · `Từ vựng & Cách đọc (lang="ja")` · `Nghĩa` · `Câu ngữ cảnh & Nguồn` · `Ngày lưu (tabular-nums)` · `Thao tác (Phát âm / Xóa)`.
  - Dài quá tự động thu gọn 2 dòng (`line-clamp-2`) và bung khi hover/chọn.
- **Trạng thái trống:** Hướng dẫn ngắn cách bấm nút Lưu trên Popup Hover; và trạng thái `Không tìm thấy từ khớp với "..."` kèm nút `[Xóa bộ lọc]`.

### 8.7 Bề mặt 7: Toolbar Popup & Icon thương hiệu (v0.2.0)
- **Icon:** Sumi & Washi, giấy `#FAF8F5`, chữ mực, con triện đỏ góc dưới phải; `public/icon/{16,32,48,96,128}.png`.
- **Popup rộng `320px`** (`entrypoints/popup/`): header `48px` (icon, `JAHOVER`, phiên bản) → 2 công tắc `role="switch"` (toàn cục; theo tên miền tab hiện tại, tên miền con bị tắt theo tên miền cha thì ghi *Đang tắt (theo …)*; trang `chrome://` khóa công tắc và báo *Không chạy trên trang nội bộ*) → dòng trạng thái từ điển / nguồn AI → nút chính *Mở Side Panel ngữ pháp* + 2 nút phụ *Sổ từ (N)*, *Cài đặt AI*. Chỉ dùng quyền `activeTab`, không dùng `tabs`.

---

## 9. Checklist Truy cập (WCAG AA) & Bảo mật Giao diện

| Tiêu chí | Yêu cầu thực thi bắt buộc cho T002 – T028 |
| :--- | :--- |
| **Tương phản (`NFR-09`)** | Mọi văn bản đạt `>= 4.5:1`, viền điều khiển đạt `>= 3.0:1` trên cả Light và Dark (theo Bảng 3.3). |
| **Bàn phím (`NFR-09`)** | Mọi nút, tab, dòng bảng, popup đã ghim đều đi được bằng `Tab` / `Shift+Tab`, kích hoạt bằng `Enter`/`Space`, đóng bằng `Esc`, có vòng `focus-visible` `2px`. |
| **Chữ Nhật (`Chương 4`)** | Mọi chuỗi tiếng Nhật gắn `lang="ja"`; văn bản Furigana nằm trong `<ruby><rt>`; không trộn tự dạng tiếng Trung. |
| **Đầu ra AI an toàn (`NFR-06`)** | Tuyệt đối render văn bản thuần (text node) cho mọi trường JSON AI và fallback `BAD_AI_OUTPUT`; không thực thi hay chèn HTML từ AI. |
| **Bảo vệ API Key (`NFR-06`)** | Không bao giờ hiển thị hay truyền API key trong `entrypoints/content` hoặc ghi ra `console.log`. |
| **Giảm chuyển động (`NFR-09`)** | Hỗ trợ đầy đủ `@media (prefers-reduced-motion: reduce)`. |
| **Chống tràn `320px`** | Side Panel không có thanh cuộn ngang ở `320px`; mọi container flex dùng `min-w-0`. |

---

## 10. Hướng dẫn Chuyển giao sang `T002` (`docs/preview_UI_JAHOVER.html`)

Bản xem trước HTML tĩnh ở `T002` (mở trực tiếp bằng trình duyệt không cần build server) cần minh họa đủ **5 bề mặt** và **4 lớp trạng thái** trên cả chế độ **Sáng / Tối**:
1. **Thanh chuyển nhanh trên cùng bản preview:** Chuyển qua lại 5 bề mặt (`Popup Hover + Ngăn Kanji`, `Thanh bôi đen & Dịch nhanh`, `Side Panel 320px`, `Trang Cài đặt + Nguồn/Giấy phép`, `Trang Sổ từ`), nút đổi **Sáng / Tối**, và bộ chọn **Trạng thái** (`Có dữ liệu`, `Đang tải`, `Trống`, `Lỗi`, `Xác nhận riêng tư lần đầu`).
2. **Popup Hover:** Demo trực tiếp mục `食べられなかった` (có chuỗi khôi phục thể → `食べる`, nhãn `dịch máy`, nút `Xem EN`, nút Ghim, Lưu từ, Phát âm) và bấm vào chữ `食` mở sang **Ngăn chi tiết Kanji** (âm Hán–Việt `THỰC`, lưới ô vuông, On/Kun, bộ thủ, 6 từ ghép).
3. **Side Panel:** Đặt trong khung mô phỏng đúng bề rộng **`320px`** (có nút thử `320px` / `400px`) để kiểm tra trực tiếp khả năng đọc không tràn ngang.
4. **Cài đặt & Sổ từ:** Demo đủ form Ollama + thông báo khóa bảo mật + màn hình ghi công EDRDG/CC BY-SA + bảng Sổ từ có chọn nhiều & xuất CSV.
