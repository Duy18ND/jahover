# PROGRESS · JAHOVER (file bàn giao, đọc file này trước; cập nhật 17/12/2026, giữ ≤ 30 dòng)

**Dự án:** Chrome Extension MV3 đọc tiếng Nhật cho người Việt: rê chuột tra từ/Kanji offline, bôi đen dịch nhanh, Side Panel giải thích ngữ pháp bằng AI, lưu từ + xuất CSV Anki.
**Stack:** WXT, React 19, TypeScript, Tailwind v4, Dexie, Vitest. **Kiểm tra:** `npm test` (497 qua; chạy từ PowerShell, Git Bash sẽ lỗi) · `npm run typecheck` · `npm run test:e2e` (17 qua, tự build; NFR-01 p95 20,6ms, NFR-03 27,3s) · `npm run zip` (11.02 MB).
**Đọc thêm khi cần:** `docs/SRS_JAHOVER.docx` (yêu cầu FR), `DESIGN.md` (UI; Side Panel 8.4, Cài đặt 8.5), `docs/Phan_Cong_Team.xlsx` (việc T001–T032). Không đọc `data/`, `public/data/`, `.output/`, `node_modules/`, `.env`.

## Đã xong
- M0–M1: T001–T005, T012–T017 (dữ liệu từ điển, lược đồ, deinflect, hover popup, ngăn Kanji); T019, T020, T026, T027 (dịch nhanh, provider AI, sổ từ, CSV).
- T022: mở Side Panel, cache 500 câu, hủy yêu cầu (`core/grammar/{cache,analyze,session,requests}.ts`, nối ở `background.ts`).
- T021: prompt v4 + lược đồ + bộ kiểm (`core/grammar/prompt.ts`), đã chấm đủ 30/30 câu trên `gemini-flash-lite-latest` (**30/30 JSON hợp lệ lần 1**, **30/30 đúng trọng tâm**, trung vị 4,1s; **ĐẠT**, xem `docs/Danh_gia_T021.md`).
- T023: Side Panel UI (`entrypoints/sidepanel/{controller,SidePanelView,SidePanelApp,main}.tsx`, `core/aiConfig.ts`, `containsKanji`): nối grammar session/panel, đủ trạng thái, text-only NFR-06, furigana chỉ khi có Kanji & `reading` khác rỗng, 320px.
- T025 + T028: Trang Cài đặt & Nguồn/Giấy phép (`entrypoints/options/{OptionsView,OptionsApp,main}.tsx`, mở rộng `core/settings.ts` & `core/aiConfig.ts`, khóa `TRUSTED_CONTEXTS` ở `background.ts`): phím/tên miền/theme/giọng Nhật, nguồn AI + kiểm tra kết nối + quyền tùy chọn Groq/OpenRouter + `OLLAMA_ORIGINS`, xóa tách biệt cache/sổ từ/API key có `<dialog>` xác nhận (FR-22..25), tab Nguồn/Giấy phép đủ ghi công EDRDG CC BY-SA 4.0, nhãn dịch máy, JLPT tham khảo, 0 telemetry (FR-03).
- T009: Translator API ja→vi (`docs/Ghi_chu_T009_Translator_API.md`); đã sửa UI trang HTTP, báo % `downloadprogress`, gắn nhãn `dịch máy`, và Việt hóa `adj-f` trong `posLabels.ts`.
- T007 + T008: đã dịch và chấm đủ 300 mục mẫu trong `docs/Cham_Mau_Dich_T008.xlsx` (**280 Đúng · 19 Gượng · 1 Sai** = **99,7%** đúng nghĩa, **ĐẠT** ngưỡng 90%).
- T018: đã thử hover thực tế `.output/chrome-mv3` trên **10 trang tiếng Nhật thật** (Wikipedia JP, Qiita, Zenn, Aozora Bunko, Yahoo! Japan, Hatena, Jisho, MDN JP, Livedoor News, note.com): 10/10 đạt, 0 lỗi chặn.
- T029 (Playwright ở `e2e/`, đạt NFR-01..04) và T030 (rà soát bảo mật, đã sửa 2 lỗi mức cao): xem `docs/Bao_cao_T029_T030.md`.
- T006 + T024: chốt bỏ nhãn JLPT offline MVP (`OptionsView.tsx`, `README.md`, `DESIGN.md`); đã thử thật **Ollama (`qwen2.5:3b` + `OLLAMA_ORIGINS`)** & **Gemini** trên `.output/chrome-mv3`, vá 2 lỗi thực tế ở `core/aiConfig.ts` (timeout Ollama `60s` cho cold-load, đổi mặc định Gemini `gemini-2.5-flash` 404 → `gemini-flash-latest`). Biên bản `docs/Nghiem_thu_T031.md` đạt 5/6 tiêu chí DoD (còn bước nhập CSV vào Anki Desktop do máy chưa cài Anki).
- T010 + T011: dịch đủ **25.657/25.657 mục (100%)** (`0` lỗi, `dictVersion 0792156d2e91`), kiểm mẫu 200 mục (`docs/Cham_Mau_Dich_T011.xlsx`, `docs/Ra_soat_T011.md`): **178 Đúng · 19 Gượng · 3 Sai = 98,5% ĐẠT**, đã sửa cả 3 lỗi + `Manchester`, ghép `npm run data` + vá ổn định nạp IndexedDB (`schema.ts` relaxed, `background.ts` retry + keepAlive).
- T032: đã viết `README.md`, 3 ảnh demo (`docs/demo/`), đóng gói `.output/jahover-0.1.0-chrome.zip` (11.02 MB). Excel (`docs/Phan_Cong_Team.xlsx`) đã đồng bộ **31/32 việc Done** (chỉ còn **T031 `In Review`** chờ bước nhập CSV vào Anki Desktop). Các thay đổi T010/T011/T021/T024/T031 đã commit cục bộ (chưa push).

## Việc tiếp
1. **Duy nhất còn lại để chốt 32/32:** Cài/mở **Anki Desktop** nhập thử 1 file CSV từ JAHOVER (`docs/Nghiem_thu_T031.md` mục 4) để đóng **T031 → Done**.
2. Sau khi chốt **T031 → Done** (32/32), commit nốt biên bản và quyết định `git push` / phát hành.

## Lưu ý
- Chỉ lưu một API key mỗi lúc: đổi nhà cung cấp rồi lưu thì phải dán key mới (cố ý, để key không gửi nhầm nơi).
- Đổi prompt/lược đồ thì tăng `version` trong `prompt.ts` (có test nhắc), rồi `npm run eval:grammar`.
- Gemini miễn phí: Flash khoảng 20 lượt/ngày mỗi model, reset 15:00 giờ VN, hay trả 503.
- T010 đã mở được luồng `gemini-3.5-flash-lite` chạy `--batch 100` rất nhanh (không còn kẹt mức 20 lượt/ngày của Flash thường).
