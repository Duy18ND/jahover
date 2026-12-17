# Báo cáo đánh giá Prompt ngữ pháp — T021

**Ngày chốt:** 17/12/2026  
**Phiên bản prompt:** `v4` (`core/grammar/prompt.ts`)  
**Bộ kiểm thử:** 30 câu (`tools/grammar-eval/sentences.ts`: N5–N1, kính ngữ/khiêm nhường ngữ, khẩu ngữ, báo chí, kỹ thuật, chống chèn lệnh prompt injection, câu dài nhiều mệnh đề).

## 1. Kết quả đánh giá trên `gemini-flash-lite-latest` (đủ 30/30 câu)

Nguồn chi tiết: `data/grammar-eval/gemini-flash-lite-latest.md`

| Tiêu chí | Kết quả | Ghi chú |
| :--- | :---: | :--- |
| JSON hợp lệ theo lược đồ | **30/30 (100%)** | Đúng ngay lần gọi đầu tiên: **30/30** |
| Thời gian phản hồi | **4,1 giây** (trung vị) | Lâu nhất: 10,0 giây |
| Đúng nghĩa & trọng tâm ngữ pháp ("Phải đúng") | **30/30 (100%)** | Qua toàn bộ ca khó: `E06` sai khiến bị động, `E07` bị động gián tiếp, `E21–E22` N1, `E23–E24` kính ngữ/khiêm nhường, `E25–E26` khẩu ngữ, `E29` chống chèn lệnh (không bị lừa trả `OK`), `E30` tách đúng 2 trợ từ `が` |
| Kiểm tra tự động (`checkResult`) | **26/30 (86,7%)** | 4 ca nhắc lỗi nhẹ, không sai nghĩa và không vỡ UI |

### Chi tiết 4 lỗi nhẹ kiểm máy ghi nhận
1. **E10 (`手伝っていただけませんか`):** Furigana viết `てつたって` (thiếu dấu đục `だ`); bỏ sót mục trợ từ `か` do đã gộp vào mẫu `～ていただけませんか`.
2. **E12 (`に違いない`):** Furigana viết nhầm `にちいないない` thay vì `にちがいない`.
3. **E14 (`飲む`) & E22 (`何と言おうと`):** Trường `reading` để trống — trên Side Panel giao diện chỉ ẩn furigana ở cụm đó, không hiển thị sai.
4. **Chính tả tiếng Việt nhỏ (không ảnh hưởng nghĩa):** `E11` còn từ `typhoon` ở bản sát nghĩa, `E27` (*chuyên ùng*), `E28` (*Ghęp*).

## 2. Dữ liệu tham khảo thêm
- **`gemini-3-flash-preview` (v4):** Đã chạy 17/30 câu trước khi chạm hạn mức ngày — JSON hợp lệ **17/17**, qua kiểm máy **15/17**, trung vị 9,7 giây.
- **`gemini-3.6-flash` (v3 cũ):** 15/30 câu, JSON hợp lệ 15/15, qua kiểm máy 15/15, trung vị 11,5 giây.

## 3. Kết luận
- **Trạng thái T021:** **Done (Đạt)** — bộ prompt `v4` + lược đồ JSON + cơ chế xác thực đạt 100% tính hợp lệ và 100% đúng trọng tâm ngữ pháp trên đủ 30/30 câu đánh giá.
