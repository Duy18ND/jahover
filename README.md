# JAHOVER · Từ điển & Ngữ pháp Nhật–Việt

Tiện ích Chrome (Manifest V3) giúp người Việt đọc tiếng Nhật trực tiếp trên mọi trang web: **rê chuột tra từ & chữ Hán offline**, **bôi đen dịch nhanh cục bộ**, **giải thích ngữ pháp chuyên sâu trong Side Panel bằng AI**, và **lưu từ vựng xuất CSV cho Anki**.

---

## Tính năng chính

- **Tra từ điển offline tức thì (`Shift + rê chuột`):**
  - Kho từ điển **JMdict + KANJIDIC2 + KRADFILE** lưu cục bộ trong IndexedDB, tự động khôi phục thể chia động từ/tính từ và tìm khớp dài nhất (longest match).
  - Giao diện Shadow DOM cô lập CSS hai chiều, tự động chống tràn viền, hỗ trợ văn bản có `<ruby>` và chữ dọc (`writing-mode: vertical-rl`), không cướp focus, đóng nhanh bằng `Esc`.
- **Ngăn chi tiết Kanji:**
  - Bấm vào bất kỳ chữ Hán nào trong popup để xem âm **Hán–Việt**, âm On/Kun, số nét, cấp học Jōyō, bộ thủ & thành phần cấu tạo, cùng từ ghép thông dụng.
- **Bôi đen & Dịch nhanh cục bộ:**
  - Bôi đen đoạn tiếng Nhật (`≤ 500` ký tự) để dịch nhanh bằng **Chrome Translator API** trên trang HTTPS (có báo tiến trình tải model lần đầu và gắn nhãn `dịch máy`), không tự gửi dữ liệu ra ngoài khi chưa bấm.
- **Side Panel phân tích ngữ pháp bằng AI (tối ưu từ bề rộng `320px`):**
  - Trả về bản dịch tự nhiên, bản dịch sát cấu trúc, tách cụm từ có màu vai trò (chỉ bật furigana khi cụm có chữ Hán), phân tích trợ từ, mẫu ngữ pháp (kèm cấp JLPT tham khảo nếu có) và sắc thái câu.
  - Lưu cache cục bộ tới **500 câu** (câu lặp không gọi AI lần hai), hỗ trợ hủy yêu cầu đang chạy (`AbortController`), và hiện thẻ xác nhận quyền riêng tư trước lần gửi đầu tiên tới AI đám mây.
  - Hỗ trợ **Google Gemini (`gemini-flash-latest`)**, **Groq**, **OpenRouter**, hoặc **Ollama chạy cục bộ trên máy**.
- **Toolbar Popup (v0.2.0):** bật/tắt nhanh toàn cục hoặc theo trang đang đọc, xem trạng thái từ điển/AI, mở Side Panel, Sổ từ, Cài đặt.
- **Lịch sử câu ngữ pháp (v0.2.0):** nút đồng hồ trên Side Panel, tìm/mở lại/xóa các câu đã phân tích mà không tốn lượt AI.
- **Sổ từ & Xuất CSV cho Anki:**
  - **Sao lưu / Khôi phục JSON** (gộp theo `term+reading`, tối đa 5 MB / 20.000 mục); URL nguồn tự lược `?query` và `#hash`.
  - Lưu từ kèm câu ngữ cảnh và đường dẫn nguồn; tìm kiếm nhanh (phím `/`), xóa hàng loạt có hộp thoại xác nhận, và xuất CSV UTF-8 đã vô hiệu hóa công thức (`=`, `+`, `-`, `@`).

---

## Ảnh minh họa thực tế

### Popup tra từ offline trên trang tiếng Nhật thật
![Popup hover trên Wikipedia tiếng Nhật](docs/demo/hover-popup-wikipedia.png)

### Hỗ trợ văn bản có Furigana (`<ruby>`) trên Aozora Bunko
![Popup hover trên Aozora Bunko](docs/demo/hover-popup-aozora.png)

### Side Panel phân tích ngữ pháp ở bề rộng `320px` (Sáng & Tối, đủ trạng thái)
![Side Panel ngữ pháp ở 320px](docs/demo/sidepanel-320px.png)

---

## Cài đặt

**Yêu cầu:** Google Chrome (hoặc trình duyệt nhân Chromium) phiên bản **128 trở lên**.

### Cách 1: Cài nhanh từ gói ZIP phát hành
1. Giải nén file `.output/jahover-0.1.0-chrome.zip` (hoặc gói `.zip` phát hành) vào một thư mục cố định trên máy.
2. Mở Chrome và truy cập `chrome://extensions/`.
3. Bật **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
4. Bấm **Tải tiện ích đã giải nén (Load unpacked)** và chọn thư mục vừa giải nén (chứa `manifest.json`).
5. Đợi khoảng 15–25 giây ở lần cài đầu để JAHOVER tự nạp kho từ điển offline vào trình duyệt.

### Cách 2: Build từ mã nguồn
Yêu cầu **Node.js 20+** và `npm`:

```bash
git clone <url-repo>
cd Dich_Thuat
npm install
npm run build
```

Sau khi build xong, nạp thư mục `.output/chrome-mv3` vào Chrome theo bước 2–5 ở Cách 1.  
Để đóng gói file `.zip` chia sẻ:

```bash
npm run zip
```

---

## Hướng dẫn sử dụng nhanh

1. **Tra từ & Kanji:** Giữ phím `Shift` (có thể đổi sang `Alt`, `Ctrl` hoặc *Không cần phím* trong Trang Cài đặt) và rê chuột vào từ tiếng Nhật trên bất kỳ trang web nào. Bấm chữ Hán trong popup để mở Ngăn Kanji, bấm biểu tượng đánh dấu để lưu vào Sổ từ.
2. **Dịch nhanh & Phân tích ngữ pháp:** Bôi đen câu tiếng Nhật (`≤ 500` ký tự) → bấm **Dịch nhanh** hoặc **Phân tích ngữ pháp ↗** để mở Side Panel.
3. **Cấu hình nguồn AI (cho Side Panel):**
   - Mở **Trang Cài đặt** của tiện ích (bấm biểu tượng bánh răng trên Side Panel hoặc chuột phải vào biểu tượng JAHOVER → *Tùy chọn*).
   - Chọn **Google Gemini API** (mặc định `gemini-flash-latest`), **Groq**, **OpenRouter** và dán API key của bạn; bấm **Kiểm tra kết nối** để xác nhận.
   - Hoặc chọn **Ollama (Cục bộ)** để phân tích hoàn toàn trên máy mà không gửi câu ra ngoài. Trước khi chạy Ollama, bật CORS cho Chrome Extension:
     ```bash
     OLLAMA_ORIGINS="chrome-extension://*" ollama serve
     ```
4. **Nhập Sổ từ CSV vào Anki Desktop:** Trong Anki chọn `File → Import` → chọn file `.csv` xuất từ Sổ từ → đặt **Field separator** là **Comma (`,`)** *(do nghĩa tiếng Việt có thể chứa dấu `;` nên Anki dễ đoán nhầm sang Semicolon)*, tắt *Allow HTML in fields*, ánh xạ các cột `Term, Reading, Meaning, Sentence, Source, SavedAt` và bấm **Import**.

---

## Lệnh phát triển & kiểm thử

| Lệnh | Mục đích |
| :--- | :--- |
| `npm run dev` | Chạy WXT ở chế độ phát triển |
| `npm test` | Chạy toàn bộ bộ unit test (Vitest — chạy từ PowerShell trên Windows) |
| `npm run typecheck` | Kiểm tra kiểu TypeScript (`wxt prepare && tsc --noEmit`) |
| `npm run test:e2e` | Build và chạy bộ kiểm thử E2E bằng Playwright (`e2e/`) |
| `npm run build` | Build bản production vào `.output/chrome-mv3` |
| `npm run zip` | Đóng gói file `.zip` phát hành trong `.output/` |

---

## Nguồn dữ liệu, Giấy phép & Quyền riêng tư

Chi tiết từng quyền của extension: xem [PRIVACY.md](PRIVACY.md).

- **EDRDG (JMdict, KANJIDIC2, KRADFILE):** Dữ liệu từ điển gốc thuộc *Electronic Dictionary Research and Development Group (EDRDG)*, sử dụng theo giấy phép **CC BY-SA 4.0** ([edrdg.org/edrdg/licence.html](https://www.edrdg.org/edrdg/licence.html)).
- **Nghĩa tiếng Việt (Tác phẩm phái sinh):** Phần nghĩa tiếng Việt trong từ điển offline do máy dịch (LLM) tạo ra và phát hành theo giấy phép **CC BY-SA 4.0**; mọi nghĩa tiếng Việt trên giao diện đều gắn nhãn `dịch máy` kèm nút xem nghĩa gốc tiếng Anh (`EN`).
- **Phân cấp JLPT (N5–N1):** Phiên bản MVP **không gắn nhãn JLPT vào từ điển offline** (do JLPT chính thức không công bố danh sách từ vựng từ năm 2010, tránh sai lệch và rủi ro giấy phép); nhãn `N5–N1 · tham khảo` chỉ xuất hiện ở phần mẫu ngữ pháp do AI ước lượng trong Side Panel (bỏ trống nếu không chắc chắn).
- **Quyền riêng tư (0 Telemetry):**
  - Không có máy chủ trung gian, không thu thập lịch sử duyệt web hay lịch sử tra từ offline.
  - Khóa API lưu cục bộ trong `chrome.storage.local` ở mức `TRUSTED_CONTEXTS`, chỉ gửi qua HTTP header tới nhà cung cấp bạn chọn, tuyệt đối không truyền vào trang web hay content script.
  - Mọi đầu ra từ AI trong Side Panel chỉ render dạng văn bản thuần (chống XSS).
