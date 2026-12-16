# Project Idea Brief: Japanese Hover-Translate & Grammar AI Chrome Extension

> **Status:** Gate 1 Approved (Idea Locked) — Ready for Gate 2 Analysis (SRS, Architecture Deep-Dive, UI/UX & Task Breakdown)  
> **Domain:** `MODE: WEB` (Chrome Extension Manifest V3)  
> **Target Audience:** Solo Developer (`d:\BAITAP\Tool\Dich_Thuat`)  
> **Handoff Note:** Tài liệu này chốt ý tưởng cốt lõi theo **Hướng 1 (Hybrid Instant-Lookup + AI Grammar Side Panel)** để Claude/Agent phân tích chuyên sâu ở bước tiếp theo.

---

## 1. Tóm tắt Ý tưởng (Executive Summary)

Xây dựng một **Chrome Extension (Manifest V3)** giúp người Việt đọc và học tiếng Nhật trực tiếp trên mọi trang web, kết hợp **2 cơ chế tương tác tách biệt** để tối ưu tốc độ, chi phí (0đ) và độ sâu khi học:

1. **Trỏ chuột (Hover + phím tắt `Shift`/`Alt`) — Offline, `< 50ms`, miễn phí vĩnh viễn:**
   - Tra **từ vựng** tức thì tại vị trí con trỏ chuột (tự động đưa động từ/tính từ chia thể về dạng nguyên mẫu, vd: `食べられなかった` → `食べる`).
   - Xem chi tiết **Chữ Hán (Kanji)** gồm **Âm Hán–Việt** (vd: `食` = THỰC), Onyomi/Kunyomi, bộ thủ, số nét, cấp JLPT và từ ghép mẫu.
2. **Tô chuột / Bôi đen câu (Text Selection) — Dịch nhanh + AI giải thích ngữ pháp:**
   - Popup dịch nhanh câu/đoạn sang tiếng Việt + nút phát âm (`ja-JP`).
   - Nút **"Giải thích ngữ pháp"** mở **Chrome Side Panel** gọi AI phân tích cấu trúc câu: tách cụm từ + Furigana, giải thích trợ từ (`は/が/に/で`), chỉ ra mẫu ngữ pháp JLPT (`～わけにはいかない`, kính ngữ...) và sắc thái tự nhiên.

---

## 2. Vấn đề giải quyết & Người dùng mục tiêu

- **Vấn đề hiện tại:**
  - *Google Translate Extension:* Dịch đoạn nhanh nhưng không có Furigana, không tách từ, không giải thích ngữ pháp và không có âm Hán–Việt.
  - *Yomitan / 10ten:* Hover tra từ và chia ngược động từ cực tốt nhưng chủ yếu Nhật–Anh, không giải thích ngữ pháp cả câu.
  - *Mazii Extension:* Có Nhật–Việt & Hán–Việt nhưng giao diện nặng, có quảng cáo/giới hạn gói, dịch ngữ pháp theo ngữ cảnh còn cứng.
  - Người học phải nhảy qua lại giữa 3 công cụ (Google Dịch + Mazii + ChatGPT) khi đọc 1 bài báo hoặc tài liệu tiếng Nhật.
- **Người dùng mục tiêu:** Người Việt học tiếng Nhật (N5–N1), sinh viên IT/BrSE, người đọc tin tức NHK, tài liệu kỹ thuật hoặc truyện chữ trên trình duyệt.

---

## 3. Phạm vi MVP (Milestone 1)

### In Scope (Làm trong MVP)
1. **Hover Lookup (Trỏ chuột tra từ offline):**
   - Bắt vị trí ký tự dưới con trỏ chuột (`caretPositionFromPoint` / `caretRangeFromPoint`), lấy cửa sổ ~16–20 ký tự.
   - Chạy bộ **Japanese Deinflector + Longest-Match Prefix Lookup** trên từ điển IndexedDB.
   - Hiển thị popup gọn trong Shadow DOM: Từ gốc, Furigana, nghĩa tiếng Việt, loại từ, cấp JLPT, nút phát âm Web Speech (`ja-JP`).
   - Hỗ trợ giữ phím bổ trợ (`Shift` / `Alt`) hoặc bật/tắt nhanh để không gây phiền khi lướt web.
2. **Kanji Breakdown (Phân tích Chữ Hán):**
   - Nhấn vào từng chữ Kanji trong popup để xem: **Âm Hán–Việt**, nghĩa gốc, âm On/Kun, bộ thủ, số nét, cấp JLPT, và vài từ ghép phổ biến.
3. **Selection Translate + AI Grammar Side Panel (Tô đen dịch & ngữ pháp):**
   - Bôi đen câu/đoạn → hiện nút nổi dịch nhanh sang tiếng Việt.
   - Bấm **"Phân tích ngữ pháp"** → mở **Chrome Side Panel** hiển thị:
     - Bản dịch tự nhiên + bản dịch sát nghĩa.
     - Câu gốc có gắn Furigana / tách cụm.
     - Phân tích từng mẫu ngữ pháp & vai trò trợ từ.
   - **Cache kết quả AI** theo hash của câu trong `chrome.storage.local` / IndexedDB để hỏi lại không tốn lượt AI.
4. **Sổ tay Từ vựng cục bộ & Export Anki:**
   - 1 click lưu từ vựng + câu ngữ cảnh + URL nguồn vào bộ nhớ trình duyệt.
   - Màn hình quản lý danh sách từ đã lưu (tìm kiếm, xóa, xuất file `.csv` tương thích Anki).
5. **Trang Cài đặt (Options / Popup Settings):**
   - Chọn phím tắt kích hoạt hover, bật/tắt extension theo domain.
   - Chọn nguồn dịch nhanh & nguồn AI (**Gemini API Free Tier BYOK**, dự phòng OpenRouter/Groq, hoặc **Ollama local** chạy offline).

### Out of Scope (Chuyển sang Phase 2)
- OCR quét chữ trong ảnh / Manga / PDF dạng ảnh.
- Phụ đề song ngữ trực tiếp trên YouTube / Netflix.
- Backend đồng bộ tài khoản Cloud & Web App ôn tập SRS riêng.
- Thu phí / hệ thống tài khoản thương mại.

---

## 4. Kiến trúc & Tech Stack đề xuất (Zero-Server, Chi phí 0đ)

| Thành phần | Công nghệ đề xuất | Lý do lựa chọn |
| :--- | :--- | :--- |
| **Extension Framework** | **WXT** (hoặc Vite + CRXJS) — Manifest V3 | DX hiện đại, hot-reload tốt, hỗ trợ sẵn `createShadowRootUi` và Side Panel. |
| **UI Layer** | **React + TypeScript + Tailwind CSS** | Gọn, dễ maintain cho 1 dev; tách riêng CSS trong **Shadow DOM** để không xung đột với website ngoài. |
| **Offline Dictionary Storage** | **IndexedDB (`Dexie.js`)** trong Background Service Worker | Lưu hàng chục nghìn mục từ & Kanji mượt mà, không bị giới hạn 10MB của `chrome.storage.local`. |
| **Japanese Lookup Engine** | **Deinflector + Longest-Match** (kiến trúc tham khảo Yomitan) | Nhẹ, tốc độ `< 50ms`, không cần nạp bộ từ điển `kuromoji` (~18MB) vào từng tab trình duyệt. |
| **Translation Provider** | Interface `TranslationProvider` (Adapter Pattern) | Dễ đổi giữa endpoint dịch nhanh (dùng cá nhân), Gemini API, Google Cloud Translate hoặc DeepL mà không sửa UI. |
| **AI Grammar Provider** | Interface `AIProvider` (BYOK — **0đ server**) | Hỗ trợ mặc định **Google Gemini API Free Tier** (dòng Flash), dự phòng **Groq/OpenRouter Free** và **Ollama Local**. |

---

## 5. Chiến lược Dữ liệu Từ điển & Bản quyền

> **Nguyên tắc bắt buộc:** Không cào/sao chép trái phép cơ sở dữ liệu đóng của bên thứ ba (như Mazii).

- **Cấu trúc từ vựng & chia thể:** Dựa trên nguồn mở chuẩn **JMdict** (EDRDG — giấy phép CC BY-SA 4.0).
- **Chữ Hán & Bộ thủ:** **KANJIDIC2** + **KRADFILE** (EDRDG — CC BY-SA 4.0).
- **Âm Hán–Việt:** Kết hợp dữ liệu mở **Unicode Unihan (`kVietnamese`)** và các bộ dữ liệu Hán–Việt mã nguồn mở đã kiểm chứng.
- **Nghĩa tiếng Việt (Từ vựng):** Cần Claude đánh giá & thiết kế pipeline build dữ liệu offline sạch (vd: kết hợp từ điển Nhật–Việt mã nguồn mở có giấy phép rõ ràng, fallback nghĩa Anh từ JMdict nếu thiếu, hoặc công cụ tiền xử lý build-time tạo file JSON/IndexedDB nén nhỏ gọn).

---

## 6. Các Rủi ro Kỹ thuật & Điểm mù cần Claude phân tích sâu hơn

1. **Pipeline xây dựng & dung lượng bộ từ điển offline:**
   - Nguồn từ điển Nhật–Việt mở nào tốt nhất, hợp pháp nhất và có độ phủ N5–N1 ổn nhất?
   - Làm sao nén dữ liệu từ điển để gói extension nhẹ (hoặc nạp lần đầu khi mở extension) mà khởi động vẫn nhanh trên Chrome MV3?
2. **Độ chính xác của thuật toán Deinflector & Hover Scanner:**
   - Xử lý văn bản nằm trong `<ruby>` (đã có sẵn Furigana trên NHK/wiki), thẻ `input/textarea`, Shadow DOM lồng nhau, chữ viết dọc (`writing-mode: vertical-rl` trên web tiểu thuyết Nhật như Syosetsu).
3. **Chính sách & Giới hạn Manifest V3:**
   - Vòng đời Service Worker bị Chrome tự ngủ (idle termination) → chiến lược quản lý kết nối IndexedDB và hủy request AI đang chạy khi user đổi câu.
   - Quyền `host_permissions` tối thiểu để không bị cảnh báo nặng nếu sau này đưa lên Chrome Web Store.
4. **Prompt Engineering & Structured Output cho AI Ngữ pháp:**
   - Thiết kế JSON schema chuẩn cho kết quả phân tích ngữ pháp (để render UI đẹp thay vì 1 khối markdown dài khó đọc), tối ưu số token để tiết kiệm hạn mức miễn phí của Gemini Free Tier.
5. **Trải nghiệm UI/UX không gây rối mắt:**
   - Vị trí hiển thị popup hover thông minh (tránh tràn viền màn hình), cơ chế giữ popup mở để click tra sâu chữ Kanji (pin/lock popup), và dark/light mode tự động.

---

## 7. Câu hỏi còn mở & Gợi ý bước tiếp theo cho Claude

### Câu hỏi cần chốt thêm với User trước khi code
1. **Mục đích phát hành:** Làm tool **cá nhân / đồ án / portfolio** hay nhắm tới **phát hành công khai trên Chrome Web Store**? *(Ảnh hưởng trực tiếp đến chọn provider dịch nhanh và kiểm duyệt bản quyền từ điển).*
2. **Trình độ mục tiêu ưu tiên cho bộ từ điển MVP:** Tập trung chuẩn sạch cho **JLPT N5–N2** trước hay phủ toàn bộ JMdict (~200k mục từ)?

### Đề xuất đầu việc tiếp theo (Gate 2 → Gate 3)
1. **Thiết kế Data Pipeline từ điển:** Chọn nguồn dữ liệu Nhật–Việt + Hán–Việt mở, định nghĩa schema IndexedDB (`terms`, `kanji`, `saved_words`, `grammar_cache`).
2. **Lập đặc tả kỹ thuật (SRS rút gọn) & Kiến trúc thư mục WXT:** Chia rõ `content`, `background`, `sidepanel`, `options`, `core/japanese`, `core/providers`.
3. **Thiết kế UI/UX (`DESIGN.md`):** Quy chuẩn cho Hover Popup, Kanji Drawer, Selection Toolbar và Grammar Side Panel.
4. **Chia Milestone thực thi cho 1 dev:** Chia theo lát cắt dọc (Vertical Slice) từ M1 (Hover + Kanji offline) → M2 (Selection + AI Grammar Side Panel) → M3 (Saved Deck + Anki Export + Polish).
