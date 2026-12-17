# Rà soát 200 mục bản dịch đầy đủ (T011)

Rút mẫu ngẫu nhiên lặp lại được bằng `sample(..., seed='T011')` trên toàn bộ **25.657** mục đã dịch ở T010 (**180 từ vựng + 20 Kanji**, loại trừ toàn bộ 300 mục đã chấm ở T007/T008). Kết quả chấm chi tiết từng dòng được lưu kèm trong [Cham_Mau_Dich_T011.xlsx](Cham_Mau_Dich_T011.xlsx).

## 1. Kiểm tra tự động toàn bộ kho T010 (25.657 mục)

- **Tổng mục phạm vi SRS 6.3:** `25.657` (`22.683` từ thông dụng + `2.974` Kanji jōyō/jinmeiyō)
- **Đạt kiểm tra cấu trúc & khớp `sourceHash`:** **25.657 / 25.657 (100%)**, `0` lỗi, `0` mục cũ/lệch nguồn.
- **Số dòng trùng đã nén gọn khỏi `data/vi/translations.jsonl`:** `3.444` dòng (giữ đúng `25.657` dòng sạch).
- **Cảnh báo tự động (không dấu / giống tiếng Anh):** `689` mục toàn kho (`2,68%`), đa số là tên riêng, đơn vị và từ vay mượn (`California`, `Jamaica`, `FAQ`, `gen`, `caroten`).

## 2. Tổng hợp chấm 200 mục mẫu (trước khi vá)

| Hạng mục | Số lượng | Tỷ lệ |
| :--- | ---: | ---: |
| **Đúng** — đúng nghĩa, tự nhiên | 178 | 89,0% |
| **Gượng** — đúng nghĩa, câu chữ chưa hay / hơi hẹp | 19 | 9,5% |
| **Sai** — sai ít nhất một nghĩa | 3 | 1,5% |
| **Tổng đúng nghĩa (`Đúng + Gượng`)** | **197 / 200** | **98,5%** |
| **Ngưỡng cần đạt (SRS / WBS T011)** | ≥ 180 / 200 | **≥ 90,0%** |
| **Kết luận** | **ĐẠT** | **+8,5% trên ngưỡng** |

> Số ở cột `#` dưới đây trùng với cột `#` của sheet `Cham` trong `Cham_Mau_Dich_T011.xlsx`.

## 3. Danh sách lỗi Sai đã phát hiện & đã sửa ngay vào kho

| # | Mã | Từ | Bản dịch ban đầu | Vấn đề | Đã sửa thành |
|---:|---|---|---|---|---|
| 4 | `t:1044310` | クラブ (nghĩa 4) | chất bích | `clubs` trong bài Tây là **chất tép / chuồn**, không phải bích (`spades`) | `chất tép; chất chuồn` |
| 38 | `t:1007430` | だぶだぶ (nghĩa 1, 3) | nghĩa 1: rộng thùng thình; **ùng ục** / nghĩa 3: lênh láng; **sền sệt** | "ùng ục" không phải quần áo rộng; "sền sệt" (đặc) ngược nghĩa với lỏng sóng sánh tràn ra | nghĩa 1: `rộng thùng thình; lùng bùng`; nghĩa 3: `sóng sánh; tràn lênh láng` |
| 125 | `t:1459330` | 内野手 | **cầu thủ nội ứng**; cầu thủ chốt; cầu thủ infield | "nội ứng" là gián điệp bên trong, không phải sân trong bóng chày | `cầu thủ sân trong; cầu thủ phòng ngự chốt` |

*Ngoài 3 lỗi sai nghĩa trên, đã sửa thêm `#9` (`t:1130100` `マンチェスター`: `manchester` → `Manchester` viết hoa tên riêng) và chạy lại `npm run data` để ghép bản vá vào từ điển đóng gói.*

## 4. Các mục chấm Gượng (19 mục — đúng nghĩa, có thể trau chuốt thêm về sau)

| # | Từ | Đang dịch | Gợi ý cải thiện |
|---:|---|---|---|
| 7 | 明々後日 | ba ngày nữa; ngày kia nữa | "ngày kia nữa" hơi gượng → `ba ngày nữa; ngày kìa` |
| 9 | マンチェスター | manchester | Viết thường tên riêng → đã sửa thành `Manchester` |
| 13 | 講談 | kịch kể chuyện truyền thống | Là nghệ thuật một người ngồi kể kịch tính, không phải vở kịch |
| 15 | カンニング | gian lận (trong thi cử); phao | "phao" là vật liệu; hành động nên là `quay cóp` |
| 22 | 皮革 | da thuộc; thuộc da | `hide` là `da sống; da thú`, không phải động từ "thuộc da" |
| 37 | 無我 | nghĩa 1 & 2 đều ghi `vô ngã` | Nghĩa 1 đời thường nên thêm `vô tư; quên mình` |
| 47 | アドレス (nghĩa 2) | địa chỉ mạng | Nghĩa tin học rộng hơn (`địa chỉ bộ nhớ, địa chỉ mạng`) |
| 52 | 過半数 | đại đa số; phần lớn | Sát nghĩa hơn là `quá bán; trên một nửa` |
| 72 | 歌集 (nghĩa 2) | sách hát | Nên là `tuyển tập bài hát; tập ca khúc` |
| 77 | 参事官 | tham sự quan | Hơi Hán-Việt thô → `tham tán; cố vấn (bộ ngành/ngoại giao)` |
| 83 | 応対 | sự đối phó; sự tiếp đón; sự phục vụ | "đối phó" mang sắc thái tiêu cực → `ứng tiếp; tiếp đãi` |
| 89 | 泣く (nghĩa 4) | làm tổn hại uy tín; bôi nhọ; làm xấu hổ | Là tự động từ (`uy tín bị tổn hại; mang tiếng xấu`) |
| 99 | 付加 | sự thêm vào; phụ lục | `appendage/annexation` rộng hơn "phụ lục" → `sự bổ sung; đính kèm` |
| 104 | 休める | nghỉ ngơi; tạm dừng; thư giãn | Tha động từ → `cho nghỉ ngơi; tạm dừng; làm dịu` |
| 130 | ブラウン管 | ống phóng điện tử | Thuật ngữ cũ → thêm `ống tia âm cực; đèn hình CRT` |
| 152 | 公館 | dinh thự chính thức | Sát ngữ cảnh ngoại giao hơn: `công quán; dinh thự công vụ` |
| 188 | 乙 (Kanji) | thứ hai (can Ất); lạ lùng; tao nhã | Thiếu `bản sao; bộ Ất (số 5)` |
| 193 | 粒 (Kanji) | hạt; giọt; hạt nhỏ | Nên ghi rõ `lượng từ đếm hạt nhỏ` |
| 195 | 餅 (Kanji) | bánh dày | Nên ghi `bánh mochi; bánh dày Nhật` |

## 5. Cảnh báo tự động trên mẫu (7 mục)

7 mục có cờ cảnh báo ở cột `G`: `#9` (`manchester` — lỗi viết hoa, đã sửa), `#33` (`California`), `#71` (`caroten`), `#76` (`FAQ`), `#111` (`Jamaica`), `#134` (`gen`), `#153` (`tia la-de`). 6/7 mục là cảnh báo giả do tên riêng hoặc thuật ngữ khoa học không dấu.
