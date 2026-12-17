# Biên bản Nghiệm thu DoD — T031 (kèm T006 & T024)

**Dự án:** JAHOVER (Chrome Extension MV3 đọc tiếng Nhật cho người Việt)  
**Tham chiếu:** `docs/SRS_JAHOVER.docx` (Mục 10.2 — Tiêu chí hoàn thành / DoD)  
**Cập nhật:** 17/12/2026

---

## 1. Quyết định chốt T006 (Nguồn JLPT & Giấy phép)

- **Quyết định:** **Bỏ nhãn JLPT trong từ điển offline (JMdict / KANJIDIC2) ở phiên bản MVP** (theo đúng phương án dự phòng trong WBS T006: *"Ghi nguồn, giấy phép hoặc quyết định bỏ nhãn"*).
- **Lý do:**
  1. Từ năm 2010, tổ chức JLPT chính thức không công bố danh sách từ vựng/Kanji theo cấp độ; các danh sách cộng đồng mang tính ước lượng.
  2. Tránh rủi ro giấy phép (R2) và tránh hiển thị cấp độ gây nhầm lẫn cho từ điển offline; giữ dung lượng bản phát hành gọn (`~10.4 MB`).
  3. Nhãn `N5–N1 · tham khảo` chỉ hiển thị ở phần **mẫu ngữ pháp do AI ước lượng trong Side Panel** (nếu không chắc chắn sẽ để trống, không suy đoán).
- **Đã đồng bộ:** `entrypoints/options/OptionsView.tsx`, `README.md`, `DESIGN.md`, `entrypoints/options/options.test.ts`.

---

## 2. Checklist Nghiệm thu DoD (SRS 10.2)

| # | Tiêu chí DoD (SRS 10.2) | Tự động / Trước đó | Thử tay cuối cùng | Ghi chú & Bằng chứng |
| :-: | :--- | :---: | :---: | :--- |
| 1 | Cài bản build sạch, nạp từ điển xong và tra được từ khi đã **ngắt mạng** | E2E đạt (`T029`) | [ ] | Load `.output/chrome-mv3`, chờ nạp xong, tắt mạng (hoặc DevTools Offline) và hover tra từ + mở ngăn Kanji. |
| 2 | Hover đúng trên **10 trang thử**, gồm NHK News Web Easy, Wikipedia tiếng Nhật, Qiita và 1 trang truyện chữ dọc | 10/10 (`T018`) | [ ] | T018 đã đạt 10/10 (Wikipedia JP, Qiita, Zenn, Aozora Bunko chữ dọc, Yahoo! JP, Hatena, Jisho, MDN JP, Livedoor News, note.com). Thử nhanh thêm **NHK News Web Easy** (`https://www3.nhk.or.jp/news/easy/`) cho khớp đủ danh sách SRS 10.2. |
| 3 | Bộ ca **khôi phục thể** đạt 100% | **Đạt** | [x] | `npm test` (Vitest) qua 100%, bao gồm toàn bộ bộ test `core/deinflect/`. |
| 4 | Phân tích ngữ pháp chạy được với **Gemini** và **Ollama**; mọi mã lỗi có thông báo (**T024**) | Unit + Mock E2E đạt | [ ] | Thực hiện mục 3 bên dưới. |
| 5 | File **CSV nhập được vào Anki**, tiếng Nhật và tiếng Việt hiển thị đúng | Unit + E2E xuất CSV đạt | [ ] | Thực hiện mục 4 bên dưới. |
| 6 | Màn hình **nguồn & giấy phép** đầy đủ; `build`, `typecheck`, `test` trả mã `0` | **Đạt** (`T006` + `T028`) | [x] | Đã chốt T006; chạy lại `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run zip` đều mã `0`. |

---

## 3. Hướng dẫn thử tay T024 (Gemini API Key + Ollama cục bộ)

### A. Kiểm tra với Google Gemini (Flash)
1. Lấy API key miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey).
2. Mở trang **Cài đặt JAHOVER → Nguồn AI & Dịch**, chọn **Google Gemini (Flash)**, dán API key và bấm **Lưu cấu hình**.
3. Bấm **Kiểm tra kết nối** → xác nhận báo thành công màu xanh.
4. Mở một trang tiếng Nhật, bôi đen một câu (vd: `先生に褒められて、嬉しかったです。`), bấm **Giải thích ngữ pháp** → xác nhận thẻ đồng ý gửi dữ liệu lần đầu (`FR-24`) xuất hiện, sau khi đồng ý Side Panel hiển thị đầy đủ bản dịch, cụm từ, trợ từ, mẫu ngữ pháp và sắc thái.
5. **Kiểm tra báo lỗi:** Đổi tạm API key thành chuỗi sai (`invalid-key`) → bấm **Kiểm tra kết nối** hoặc phân tích câu mới → xác nhận thông báo lỗi rõ ràng (không treo, không hiện stack trace).

### B. Kiểm tra với Ollama cục bộ (đã cài sẵn `Ollama v0.40.22` trên máy)
1. Tải một model nhẹ hỗ trợ tiếng Nhật/Việt (máy hiện chưa có model nào):
   ```powershell
   ollama pull qwen2.5:3b
   ```
2. Vào **Cài đặt JAHOVER → Nguồn AI & Dịch**, chọn **Ollama (Cục bộ)** để lấy đúng `chrome-extension://<EXTENSION_ID>`.
3. Khởi chạy Ollama với biến môi trường `OLLAMA_ORIGINS`:
   - **Cách tạm thời cho phiên hiện tại** (tắt app Ollama ở khay hệ thống trước nếu đang chạy):
     ```powershell
     $env:OLLAMA_ORIGINS = "chrome-extension://<EXTENSION_ID>"
     ollama serve
     ```
   - **Hoặc cấu hình cố định trên Windows** (copy đúng lệnh hiển thị trong tab Nguồn AI rồi khởi động lại Ollama):
     ```powershell
     setx OLLAMA_ORIGINS "chrome-extension://<EXTENSION_ID>"
     ```
4. Điền model `qwen2.5:3b`, bấm **Lưu cấu hình** → **Kiểm tra kết nối** → xác nhận thành công.
5. Bôi đen một câu tiếng Nhật và bấm **Giải thích ngữ pháp** → xác nhận Side Panel trả về phân tích hợp lệ.
6. **Kiểm tra báo lỗi:** Dừng `ollama serve` rồi thử phân tích câu khác → xác nhận thông báo lỗi có nhắc kiểm tra Ollama đang chạy và `OLLAMA_ORIGINS`.

---

## 4. Hướng dẫn thử tay nhập CSV vào Anki (T031)

1. Hover và lưu ít nhất **3 từ** vào Sổ từ (nên có đủ: từ có Kanji + Furigana, từ có nghĩa tiếng Việt có dấu, và câu ngữ cảnh kèm URL).
2. Mở trang **Sổ từ đã lưu**, bấm **Xuất CSV cho Anki**.
3. Mở **Anki Desktop** → `File → Import` → chọn file `.csv` vừa xuất:
   - Kiểm tra nhận diện đúng mã hóa **UTF-8** và dấu phẩy phân tách (`,`).
   - Kiểm tra xem trước thẻ: chữ Nhật (Kanji/Kana) và tiếng Việt có dấu không bị lỗi font (`mojibake`).
   - Bấm **Import** và mở xem 1 thẻ trong bộ thẻ vừa nhập.

---

## 5. Kết quả nghiệm thu cuối

- **T006 (JLPT & giấy phép):** Đạt (bỏ nhãn JLPT offline ở MVP, đã cập nhật UI, README, DESIGN, test).
- **T024 (Gemini + Ollama):** `[ ] Đạt / Chưa đạt` — Ghi chú: `...`
- **T031 (DoD SRS 10.2 + Anki CSV):** `[ ] Đạt / Chưa đạt` — Ghi chú: `...`
