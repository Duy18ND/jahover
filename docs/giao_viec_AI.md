# Hướng dẫn giao việc cho AI — JAHOVER

Làm theo đúng thứ tự STT. Cập nhật trạng thái ở sheet `WBS_Chi_Tiet` của `Phan_Cong_Team.xlsx`.
Mã nguồn chỉ bắt đầu sau khi Gate 3 được duyệt (T003).

## Cách chọn mức

| Model · mức | Dùng khi | Việc |
|---|---|---|
| Claude Opus · High | Khó, sai thì ảnh hưởng cả sản phẩm | T007, T013, T014, T021, T030 |
| Claude Sonnet · High | Logic nhiều trạng thái | T005, T012, T020, T022 |
| Claude Sonnet · Medium | Việc code thông thường | T004, T009, T010, T016, T029 |
| Claude Sonnet · Low | Việc nhỏ, yêu cầu rõ | T027 |
| Gemini Pro · High | Quyết định thiết kế, giao diện chính | T001, T015, T023 |
| Gemini Pro · Medium | Giao diện theo DESIGN.md, nhiều trạng thái | T002, T025 |
| Gemini Flash · Medium | Giao diện nhỏ, tài liệu | T017, T019, T026, T032 |
| Gemini Flash · Low | Màn hình tĩnh | T028 |
| Thủ công | Bạn tự làm | T003, T006, T008, T011, T018, T024, T031 |

Nếu một việc làm hai lần vẫn chưa đạt tiêu chí thì nâng một bậc.

## G3 — Thiết kế UI/UX (trước mọi mã nguồn)

### 1. T001 — Chọn hướng thẩm mỹ và viết DESIGN.md
- **Model · mức:** Gemini Pro · High
- **Giao cho:** Gemini · rà soát: web-ui-ux-designer · P0 · 4 giờ · phụ thuộc: không
- **Đạt khi:** DESIGN.md có token sáng/tối, đạt AA

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T001: Chọn hướng thẩm mỹ và viết DESIGN.md (2–3 hướng, chọn 1; token màu, chữ, chuyển động). Tiêu chí: DESIGN.md có token sáng/tối, đạt AA. Chỉ sửa file thuộc phạm vi việc này.
```

### 2. T002 — Bản xem trước HTML
- **Model · mức:** Gemini Pro · Medium
- **Giao cho:** Gemini · rà soát: web-qa-engineer · P0 · 5 giờ · phụ thuộc: T001
- **Đạt khi:** Mở trực tiếp được; đủ trạng thái tải, lỗi, trống

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T002: Bản xem trước HTML (docs/preview_UI_JAHOVER.html: popup, ngăn Kanji, Side Panel, cài đặt, sổ từ). Tiêu chí: Mở trực tiếp được; đủ trạng thái tải, lỗi, trống. Chỉ sửa file thuộc phạm vi việc này.
```

### 3. T003 — Duyệt Gate 3 và cập nhật Chương 4 SRS
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: Claude · P0 · 1 giờ · phụ thuộc: T002
- **Đạt khi:** Bạn trả lời duyệt

```text
Việc thủ công: Duyệt Gate 3 và cập nhật Chương 4 SRS. Đạt khi: Bạn trả lời duyệt.
```

## M0 — Khung dự án, dữ liệu thử, spike

### 4. T004 — Khởi tạo WXT + React + TS + Tailwind + Vitest
- **Model · mức:** Claude Sonnet · Medium
- **Giao cho:** Claude · rà soát: code-reviewer · P0 · 3 giờ · phụ thuộc: T003
- **Đạt khi:** Build và typecheck trả mã 0; nạp được vào Chrome

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T004: Khởi tạo WXT + React + TS + Tailwind + Vitest (Khung dự án, git, .gitignore). Tiêu chí: Build và typecheck trả mã 0; nạp được vào Chrome. Chỉ sửa file thuộc phạm vi việc này.
```

### 5. T005 — Script tải và lọc JMdict, KANJIDIC2, KRADFILE
- **Model · mức:** Claude Sonnet · High
- **Giao cho:** Claude · rà soát: web-database-engineer · P0 · 6 giờ · phụ thuộc: T004
- **Đạt khi:** Số mục khớp số đo ở SRS 6.2

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T005: Script tải và lọc JMdict, KANJIDIC2, KRADFILE (tools/data-pipeline sinh JSON và metadata phiên bản). Tiêu chí: Số mục khớp số đo ở SRS 6.2. Chỉ sửa file thuộc phạm vi việc này.
```

### 6. T006 — Chọn nguồn JLPT và xác nhận giấy phép
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: Claude · P1 · 2 giờ · phụ thuộc: không
- **Đạt khi:** Có văn bản giấy phép; không rõ thì không dùng

```text
Việc thủ công: Chọn nguồn JLPT và xác nhận giấy phép. Đạt khi: Có văn bản giấy phép; không rõ thì không dùng.
```

### 7. T007 — Dịch thử 300 mục sang tiếng Việt và chấm
- **Model · mức:** Claude Opus · High
- **Giao cho:** Claude · rà soát: ai-engineer · P0 · 5 giờ · phụ thuộc: T005
- **Đạt khi:** Ít nhất 90% đúng nghĩa trên mẫu

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T007: Dịch thử 300 mục sang tiếng Việt và chấm (Prompt, script dịch lô, bảng chấm). Tiêu chí: Ít nhất 90% đúng nghĩa trên mẫu. Chỉ sửa file thuộc phạm vi việc này.
```

### 8. T008 — Chấm mẫu bản dịch
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: Claude · P0 · 3 giờ · phụ thuộc: T007
- **Đạt khi:** Quyết định đi tiếp hay đổi cách dịch

```text
Việc thủ công: Chấm mẫu bản dịch. Đạt khi: Quyết định đi tiếp hay đổi cách dịch.
```

### 9. T009 — Thử Translator API trong content script và Side Panel
- **Model · mức:** Claude Sonnet · Medium
- **Giao cho:** Claude · rà soát: debugger · P1 · 3 giờ · phụ thuộc: T004
- **Đạt khi:** Kết luận rõ chạy ở đâu và chất lượng

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T009: Thử Translator API trong content script và Side Panel (Ghi chú kết quả ja → vi). Tiêu chí: Kết luận rõ chạy ở đâu và chất lượng. Chỉ sửa file thuộc phạm vi việc này.
```

## M1 — Hover và Kanji offline

### 10. T010 — Dịch toàn bộ nghĩa thông dụng và Kanji jōyō/jinmeiyō
- **Model · mức:** Claude Sonnet · Medium
- **Giao cho:** Claude · rà soát: ai-engineer · P0 · 5 giờ · phụ thuộc: T008
- **Đạt khi:** Đủ số nghĩa; kiểm tra tự động đạt

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T010: Dịch toàn bộ nghĩa thông dụng và Kanji jōyō/jinmeiyō (File dữ liệu CC BY-SA, chạy tiếp được). Tiêu chí: Đủ số nghĩa; kiểm tra tự động đạt. Chỉ sửa file thuộc phạm vi việc này.
```

### 11. T011 — Kiểm tay 200 mục bản dịch đầy đủ
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: Claude · P0 · 4 giờ · phụ thuộc: T010
- **Đạt khi:** Đạt ngưỡng 90%

```text
Việc thủ công: Kiểm tay 200 mục bản dịch đầy đủ. Đạt khi: Đạt ngưỡng 90%.
```

### 12. T012 — Lược đồ Dexie và nạp lần đầu theo lô
- **Model · mức:** Claude Sonnet · High
- **Giao cho:** Claude · rà soát: web-database-engineer · P0 · 8 giờ · phụ thuộc: T005
- **Đạt khi:** Tắt SW giữa chừng vẫn nạp tiếp; dưới 90 giây

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T012: Lược đồ Dexie và nạp lần đầu theo lô (FR-01, FR-02). Tiêu chí: Tắt SW giữa chừng vẫn nạp tiếp; dưới 90 giây. Chỉ sửa file thuộc phạm vi việc này.
```

### 13. T013 — Deinflector và longest match
- **Model · mức:** Claude Opus · High
- **Giao cho:** Claude · rà soát: code-reviewer · P0 · 12 giờ · phụ thuộc: T004
- **Đạt khi:** Ít nhất 100 ca đạt 100%

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T013: Deinflector và longest match (FR-06 cùng bộ ca kiểm thử). Tiêu chí: Ít nhất 100 ca đạt 100%. Chỉ sửa file thuộc phạm vi việc này.
```

### 14. T014 — Quét văn bản tại con trỏ
- **Model · mức:** Claude Opus · High
- **Giao cho:** Claude · rà soát: debugger · P0 · 8 giờ · phụ thuộc: T004
- **Đạt khi:** Đúng trên trang thử ruby và chữ dọc

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T014: Quét văn bản tại con trỏ (FR-04, FR-05: ruby, chữ dọc, shadow root). Tiêu chí: Đúng trên trang thử ruby và chữ dọc. Chỉ sửa file thuộc phạm vi việc này.
```

### 15. T015 — Popup hover trong Shadow DOM
- **Model · mức:** Gemini Pro · High
- **Giao cho:** Gemini · rà soát: web-frontend-engineer · P0 · 8 giờ · phụ thuộc: T003,T013,T014
- **Đạt khi:** Không tràn viền; CSS không rò

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T015: Popup hover trong Shadow DOM (FR-07, FR-08, FR-09). Tiêu chí: Không tràn viền; CSS không rò. Chỉ sửa file thuộc phạm vi việc này.
```

### 16. T016 — Định tuyến thông điệp và LOOKUP
- **Model · mức:** Claude Sonnet · Medium
- **Giao cho:** Claude · rà soát: web-security-reviewer · P0 · 4 giờ · phụ thuộc: T012,T013
- **Đạt khi:** p95 dưới 50 ms

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T016: Định tuyến thông điệp và LOOKUP (Phong bì phản hồi, kiểm đầu vào). Tiêu chí: p95 dưới 50 ms. Chỉ sửa file thuộc phạm vi việc này.
```

### 17. T017 — Ngăn chi tiết Kanji
- **Model · mức:** Gemini Flash · Medium
- **Giao cho:** Gemini · rà soát: web-frontend-engineer · P0 · 5 giờ · phụ thuộc: T015,T010
- **Đạt khi:** Đủ trường; thiếu dữ liệu để trống

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T017: Ngăn chi tiết Kanji (FR-10, FR-11). Tiêu chí: Đủ trường; thiếu dữ liệu để trống. Chỉ sửa file thuộc phạm vi việc này.
```

### 18. T018 — Thử hover trên 10 trang thật
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: web-qa-engineer · P0 · 3 giờ · phụ thuộc: T016,T017
- **Đạt khi:** Không lỗi chặn

```text
Việc thủ công: Thử hover trên 10 trang thật. Đạt khi: Không lỗi chặn.
```

## M2 — Bôi đen, dịch, AI ngữ pháp

### 19. T019 — Nút nổi khi bôi đen và popup dịch
- **Model · mức:** Gemini Flash · Medium
- **Giao cho:** Gemini · rà soát: web-frontend-engineer · P0 · 4 giờ · phụ thuộc: T015
- **Đạt khi:** Chỉ hiện với chữ Nhật; chặn trên 500 ký tự

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T019: Nút nổi khi bôi đen và popup dịch (FR-12). Tiêu chí: Chỉ hiện với chữ Nhật; chặn trên 500 ký tự. Chỉ sửa file thuộc phạm vi việc này.
```

### 20. T024 — Tạo Gemini API key và cài Ollama để thử
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: Claude · P0 · 1 giờ · phụ thuộc: không
- **Đạt khi:** Key không nằm trong mã nguồn

```text
Việc thủ công: Tạo Gemini API key và cài Ollama để thử. Đạt khi: Key không nằm trong mã nguồn.
```

### 21. T020 — TranslationProvider và AIProvider
- **Model · mức:** Claude Sonnet · High
- **Giao cho:** Claude · rà soát: ai-engineer · P0 · 8 giờ · phụ thuộc: T009
- **Đạt khi:** Test giả lập đủ mã lỗi

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T020: TranslationProvider và AIProvider (Adapter Gemini và tương thích OpenAI; FR-13, FR-18). Tiêu chí: Test giả lập đủ mã lỗi. Chỉ sửa file thuộc phạm vi việc này.
```

### 22. T021 — Prompt ngữ pháp và kiểm lược đồ JSON
- **Model · mức:** Claude Opus · High
- **Giao cho:** Claude · rà soát: ai-engineer · P0 · 6 giờ · phụ thuộc: T020,T024
- **Đạt khi:** 30 câu trả JSON hợp lệ; chấm đạt

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T021: Prompt ngữ pháp và kiểm lược đồ JSON (FR-15, bộ 30 câu đánh giá). Tiêu chí: 30 câu trả JSON hợp lệ; chấm đạt. Chỉ sửa file thuộc phạm vi việc này.
```

### 23. T022 — Mở Side Panel, cache, hủy yêu cầu
- **Model · mức:** Claude Sonnet · High
- **Giao cho:** Claude · rà soát: code-reviewer · P0 · 5 giờ · phụ thuộc: T016,T020
- **Đạt khi:** Câu lặp không gọi AI lần hai

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T022: Mở Side Panel, cache, hủy yêu cầu (FR-14, FR-16, FR-17). Tiêu chí: Câu lặp không gọi AI lần hai. Chỉ sửa file thuộc phạm vi việc này.
```

### 24. T023 — Side Panel ngữ pháp
- **Model · mức:** Gemini Pro · High
- **Giao cho:** Gemini · rà soát: web-frontend-engineer · P0 · 8 giờ · phụ thuộc: T003,T021,T022
- **Đạt khi:** Đọc được ở 320px

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T023: Side Panel ngữ pháp (Đủ trạng thái; đầu ra chỉ là văn bản). Tiêu chí: Đọc được ở 320px. Chỉ sửa file thuộc phạm vi việc này.
```

## M3 — Cài đặt, sổ từ, hoàn thiện

### 25. T025 — Trang Cài đặt
- **Model · mức:** Gemini Pro · Medium
- **Giao cho:** Gemini · rà soát: web-security-reviewer · P0 · 6 giờ · phụ thuộc: T020
- **Đạt khi:** Key không vào content script

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T025: Trang Cài đặt (FR-22 đến FR-25). Tiêu chí: Key không vào content script. Chỉ sửa file thuộc phạm vi việc này.
```

### 26. T026 — Lưu từ và trang quản lý
- **Model · mức:** Gemini Flash · Medium
- **Giao cho:** Gemini · rà soát: web-frontend-engineer · P1 · 6 giờ · phụ thuộc: T016
- **Đạt khi:** Lưu trùng cập nhật ngữ cảnh

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T026: Lưu từ và trang quản lý (FR-19, FR-20). Tiêu chí: Lưu trùng cập nhật ngữ cảnh. Chỉ sửa file thuộc phạm vi việc này.
```

### 27. T027 — Xuất CSV cho Anki
- **Model · mức:** Claude Sonnet · Low
- **Giao cho:** Claude · rà soát: code-reviewer · P1 · 2 giờ · phụ thuộc: T026
- **Đạt khi:** Ô công thức bị vô hiệu hóa

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T027: Xuất CSV cho Anki (FR-21 cùng test). Tiêu chí: Ô công thức bị vô hiệu hóa. Chỉ sửa file thuộc phạm vi việc này.
```

### 28. T028 — Màn hình nguồn, giấy phép và chính sách riêng tư
- **Model · mức:** Gemini Flash · Low
- **Giao cho:** Gemini · rà soát: Claude · P0 · 2 giờ · phụ thuộc: T025
- **Đạt khi:** Đủ ghi công EDRDG và nhãn dịch máy

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx và DESIGN.md. Làm T028: Màn hình nguồn, giấy phép và chính sách riêng tư (FR-03). Tiêu chí: Đủ ghi công EDRDG và nhãn dịch máy. Chỉ sửa file thuộc phạm vi việc này.
```

### 29. T029 — Playwright cho luồng chính và đo hiệu năng
- **Model · mức:** Claude Sonnet · Medium
- **Giao cho:** Claude · rà soát: performance-engineer · P1 · 6 giờ · phụ thuộc: T023,T026
- **Đạt khi:** Test xanh; số đo ghi lại

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T029: Playwright cho luồng chính và đo hiệu năng (E2E, số đo NFR-01 đến NFR-04). Tiêu chí: Test xanh; số đo ghi lại. Chỉ sửa file thuộc phạm vi việc này.
```

### 30. T030 — Rà soát quyền, thông điệp, key, đầu ra AI
- **Model · mức:** Claude Opus · High
- **Giao cho:** Claude · rà soát: web-security-reviewer · P0 · 3 giờ · phụ thuộc: T023,T025
- **Đạt khi:** Không còn lỗi mức cao

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T030: Rà soát quyền, thông điệp, key, đầu ra AI (Báo cáo và sửa lỗi). Tiêu chí: Không còn lỗi mức cao. Chỉ sửa file thuộc phạm vi việc này.
```

### 31. T031 — Nghiệm thu DoD và nhập thử vào Anki
- **Model · mức:** Thủ công
- **Giao cho:** Thủ công · rà soát: web-qa-engineer · P0 · 4 giờ · phụ thuộc: T027,T028,T029,T030
- **Đạt khi:** Mọi mục đạt

```text
Việc thủ công: Nghiệm thu DoD và nhập thử vào Anki. Đạt khi: Mọi mục đạt.
```

### 32. T032 — README, ảnh demo, gói zip
- **Model · mức:** Gemini Flash · Medium
- **Giao cho:** Gemini · rà soát: solodev-pipeline-publisher · P2 · 4 giờ · phụ thuộc: T031
- **Đạt khi:** Người khác cài được theo README

```text
MODE: WEB. Đọc docs/SRS_JAHOVER.docx. Làm T032: README, ảnh demo, gói zip (Bản phát hành cá nhân/portfolio). Tiêu chí: Người khác cài được theo README. Chỉ sửa file thuộc phạm vi việc này.
```
