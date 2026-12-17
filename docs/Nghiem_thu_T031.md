# Biên bản Nghiệm thu DoD — T031 (kèm T006 & T024)

**Dự án:** JAHOVER (Chrome Extension MV3 đọc tiếng Nhật cho người Việt)  
**Tham chiếu:** `docs/SRS_JAHOVER.docx` (Mục 10.2 — Tiêu chí hoàn thành / DoD)  
**Cập nhật:** 17/12/2026

---

## 1. Quyết định chốt T006 (Nguồn JLPT & Giấy phép)

- **Quyết định:** **Bỏ nhãn JLPT trong từ điển offline (JMdict / KANJIDIC2) ở phiên bản MVP** (theo đúng phương án dự phòng trong WBS T006: *"Ghi nguồn, giấy phép hoặc quyết định bỏ nhãn"*).
- **Lý do:** JLPT chính thức không công bố danh sách từ vựng/Kanji từ năm 2010; bỏ nhãn offline giúp tránh rủi ro giấy phép (R2), tránh sai lệch và giữ dung lượng bản phát hành gọn (`~10.4 MB`). Nhãn `N5–N1 · tham khảo` chỉ hiển thị ở phần mẫu ngữ pháp do AI ước lượng trong Side Panel (bỏ trống nếu không chắc chắn).
- **Đã đồng bộ:** `entrypoints/options/OptionsView.tsx`, `README.md`, `DESIGN.md`, `entrypoints/options/options.test.ts`.

---

## 2. Lỗi thực tế phát hiện & đã sửa trong quá trình chạy thử T024

1. **Timeout kiểm tra kết nối Ollama quá ngắn (`15s` → `60s`):** Khi nạp model cục bộ lần đầu (`qwen2.5:3b`) từ đĩa lên GPU/RAM, Ollama cần > 15s (log server trả `499 client connection closed before llama-server finished loading`). Đã nâng riêng timeout `testAIConnection` cho Ollama lên `60_000 ms` trong `core/aiConfig.ts` + bổ sung unit test trong `core/aiConfig.test.ts`.
2. **Model mặc định Gemini bị Google ngừng cấp cho tài khoản mới (`HTTP 404`):** `gemini-2.5-flash` trả `404 ("This model models/gemini-2.5-flash is no longer available to new users")`. Đã đổi `DEFAULT_AI_MODELS.gemini` sang alias chính thức **`gemini-flash-latest`** trong `core/aiConfig.ts` + đồng bộ unit test.

---

## 3. Checklist Nghiệm thu DoD (SRS 10.2)

| # | Tiêu chí DoD (SRS 10.2) | Kết quả | Bằng chứng kiểm tra thực tế (17/12/2026) |
| :-: | :--- | :---: | :--- |
| 1 | Cài build sạch, nạp từ điển xong và tra được khi **ngắt mạng** | **Đạt** (`[x]`) | Nạp `.output/chrome-mv3` trên profile sạch (xác minh luôn FR-01 resume từ 19/25 → `ready`), ngắt mạng (`setOffline(true)`) và hover thật trên Wikipedia JP (`日本語` → `にほんご・にっぽんご`), cộng E2E `flows.spec.ts` đạt. |
| 2 | Hover đúng trên **10 trang thử**, gồm NHK News Web Easy, Wikipedia JP, Qiita và 1 trang chữ dọc | **Đạt** (`[x]`) | T018 đạt **10/10** trang Nhật thật (Wikipedia JP, Qiita, Zenn, Aozora Bunko chữ dọc, Yahoo! JP, Hatena, Jisho, MDN JP, Livedoor News, note.com) + đã thử thêm **NHK News Web Easy** (`https://news.web.nhk/news/easy/`, bấm `確認して進む / Continue`): hover `<ruby>大統領<rt>だいとうりょう</rt></ruby>` lọc đúng `<rt>` và hiện `大統領` cả khi ngắt mạng (`11/11`). |
| 3 | Bộ ca **khôi phục thể** đạt 100% | **Đạt** (`[x]`) | `npm test` qua 100% (`core/japanese/lookup.test.ts` 286 test, tổng 497/497 test). |
| 4 | Phân tích ngữ pháp chạy được với **Gemini** và **Ollama**; mọi mã lỗi có thông báo (**T024**) | **Đạt** (`[x]`) | **Ollama (`qwen2.5:3b` + `OLLAMA_ORIGINS`):** kết nối thành công (`195–3132 ms`), phân tích thật `東京へ行くつもりです。` ra JSON có cấu trúc đầy đủ; endpoint lỗi báo `NETWORK` rõ ràng.<br>**Gemini (`gemini-3-flash-preview`, do `gemini-flash-latest` vừa dùng hết quota ngày ở T010):** thẻ xác nhận `FR-24` hiện đúng, phân tích thật `先生に褒められて、嬉しかったです。` ra JSON chuẩn (`Được thầy cô khen nên tôi rất vui.`); key sai báo lỗi rõ ràng (`HTTP 400`). |
| 5 | File **CSV nhập được vào Anki**, tiếng Nhật & tiếng Việt hiển thị đúng | **Chờ nhập Anki Desktop** (`[ ]`) | Đã xuất thật file CSV 3 từ mẫu từ `notebook.html`: `529 bytes`, có **UTF-8 BOM (`EF BB BF`)**, header `Term,Reading,Meaning,Sentence,Source,SavedAt`, đủ chữ Nhật + tiếng Việt có dấu. Máy hiện **chưa cài Anki Desktop** → cần cài/mở Anki Desktop thực hiện 1 lần `File → Import` để chốt `[x]`. |
| 6 | Màn hình **nguồn & giấy phép** đầy đủ; `build`, `typecheck`, `test` trả mã `0` | **Đạt** (`[x]`) | Đã chốt T006 + T028; `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run zip` đều trả mã `0`. |

---

## 4. Hướng dẫn cài nhanh & nhập thử CSV vào Anki (để chốt nốt tiêu chí #5 của T031)

1. Cài **Anki Desktop** (từ [apps.ankiweb.net](https://apps.ankiweb.net/)) hoặc đăng nhập Anki trên máy có sẵn.
2. Mở trang **Sổ từ đã lưu** trong JAHOVER (lưu 2–3 từ có Kanji, Furigana, nghĩa Việt có dấu), bấm **Xuất CSV cho Anki**.
3. Trong Anki Desktop chọn `File → Import` → chọn file `.csv` vừa tải → xác nhận hiển thị đúng tiếng Nhật & tiếng Việt (UTF-8), đúng các cột → bấm **Import** và đánh dấu `[x]` ở tiêu chí #5.

---

## 5. Kết quả nghiệm thu

- **T006 (JLPT & giấy phép):** **Done** (đã chốt bỏ nhãn JLPT offline ở MVP).
- **T024 (Gemini + Ollama thật):** **Done** (đã xác minh cả 2 nguồn thật trên `.output/chrome-mv3` và vá 2 lỗi thực tế).
- **T031 (DoD SRS 10.2 + Anki CSV):** **In Review** (5/6 tiêu chí đạt hoàn toàn; còn thao tác mở file CSV trong Anki Desktop do máy chưa cài Anki).
