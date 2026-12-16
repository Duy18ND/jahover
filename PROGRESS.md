# PROGRESS · JAHOVER (file bàn giao, đọc file này trước; cập nhật 16/12/2026, giữ ≤ 30 dòng)

**Dự án:** Chrome Extension MV3 đọc tiếng Nhật cho người Việt: rê chuột tra từ/Kanji offline, bôi đen dịch nhanh, Side Panel giải thích ngữ pháp bằng AI, lưu từ + xuất CSV Anki.
**Stack:** WXT, React 19, TypeScript, Tailwind v4, Dexie, Vitest. **Kiểm tra:** `npm test` (495 qua; chạy từ PowerShell, Git Bash sẽ lỗi) · `npm run typecheck` · `npm run test:e2e` (17 qua, tự build).
**Đọc thêm khi cần:** `docs/SRS_JAHOVER.docx` (yêu cầu FR), `DESIGN.md` (UI; Side Panel 8.4, Cài đặt 8.5), `docs/Phan_Cong_Team.xlsx` (việc T001–T032). Không đọc `data/`, `public/data/`, `.output/`, `node_modules/`, `.env`.

## Đã xong
- M0–M1: T001–T005, T012–T017 (dữ liệu từ điển, lược đồ, deinflect, hover popup, ngăn Kanji); T019, T020, T026, T027 (dịch nhanh, provider AI, sổ từ, CSV).
- T022: mở Side Panel, cache 500 câu, hủy yêu cầu (`core/grammar/{cache,analyze,session,requests}.ts`, nối ở `background.ts`).
- T021: prompt v4 + lược đồ + bộ kiểm (`core/grammar/prompt.ts`), bộ 30 câu (`tools/grammar-eval/`). Code xong, **chờ người dùng chấm**.
- T023: Side Panel UI (`entrypoints/sidepanel/{controller,SidePanelView,SidePanelApp,main}.tsx`, `core/aiConfig.ts`, `containsKanji`): nối grammar session/panel, đủ trạng thái, text-only NFR-06, furigana chỉ khi có Kanji & `reading` khác rỗng, 320px.
- T025 + T028: Trang Cài đặt & Nguồn/Giấy phép (`entrypoints/options/{OptionsView,OptionsApp,main}.tsx`, mở rộng `core/settings.ts` & `core/aiConfig.ts`, khóa `TRUSTED_CONTEXTS` ở `background.ts`): phím/tên miền/theme/giọng Nhật, nguồn AI + kiểm tra kết nối + quyền tùy chọn Groq/OpenRouter + `OLLAMA_ORIGINS`, xóa tách biệt cache/sổ từ/API key có `<dialog>` xác nhận (FR-22..25), tab Nguồn/Giấy phép đủ ghi công EDRDG CC BY-SA 4.0, nhãn dịch máy, JLPT tham khảo, 0 telemetry (FR-03).
- T007: đã dịch đủ 300 mục mẫu; bảng chấm `docs/Cham_Mau_Dich_T008.xlsx`.
- T029 (Playwright ở `e2e/`, đạt NFR-01..04) và T030 (rà soát bảo mật, đã sửa 2 lỗi mức cao): xem `docs/Bao_cao_T029_T030.md`.
- Excel: T029, T030 đã Done; T007, T021, T022, T023, T025, T028 chưa cập nhật. Đã commit hết (không có remote, chưa push).

## Việc tiếp
- **T010 đang chạy:** `npm run translate -- --all --batch 100` (chạy lại mỗi ngày sau 15:00 tới khi xong, ~13 ngày), rồi `npm run data` để ghép vào từ điển (`translate/merge.ts`). Code đã commit, chưa push. T008 **chưa chấm**; rà soát của Claude ở `docs/Ra_soat_T008_Claude.md`.
1. Thử tay: Ollama thật với lệnh `OLLAMA_ORIGINS` mới ở tab Nguồn AI.
2. Thủ công khác: T008 chấm dịch; T021 xem `data/grammar-eval/*.md`; T018 thử hover 10 trang thật; thử end-to-end Options + Side Panel trên Chrome.
3. Còn lại: T006, T009–T011, T031–T032.

## Lưu ý
- Chỉ lưu một API key mỗi lúc: đổi nhà cung cấp rồi lưu thì phải dán key mới (cố ý, để key không gửi nhầm nơi).
- Đổi prompt/lược đồ thì tăng `version` trong `prompt.ts` (có test nhắc), rồi `npm run eval:grammar`.
- Gemini miễn phí: Flash khoảng 20 lượt/ngày mỗi model, reset 15:00 giờ VN, hay trả 503.
- Vướng: T010 (~25.700 mục) chờ chọn cỡ lô: 20 (~65 ngày), 100 (~13 ngày) hoặc bật trả phí.
