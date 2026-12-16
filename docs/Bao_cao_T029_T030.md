# T029 và T030: kiểm thử E2E, hiệu năng và rà soát bảo mật

Ngày 16/12/2026 · bản build 0.1.0 · Chromium 160 (Playwright, headless) · Intel i5-12450H, Windows 11.

## T029: hiệu năng

Chạy lại bằng `npm run test:e2e`. Số đo mới nhất nằm ở `perf-results/perf.json` (không commit).

| Yêu cầu | Ngưỡng | Đo được | Cách đo |
|---|---|---|---|
| NFR-01 hover, SW đang thức | p95 < 50 ms | p50 8,9 · **p95 18,7** · max 42 ms (lần chạy sau: p95 17,3) | 100 lần trên 10 từ, từ `mousemove` cuối tới khi kết quả có trong DOM |
| NFR-02 SW khởi động lạnh | < 500 ms | p50 22,5 · **max 38,5 ms** (lần chạy sau: max 46,7) | 10 lần, dừng hẳn SW trước mỗi lần tra |
| NFR-03 nạp lần đầu | < 90 giây | **17 giây**; trang web khựng lâu nhất 37 ms | Hồ sơ Chrome mới, tính từ lúc mở trình duyệt |
| NFR-04 gói cài | < 15 MB | **10 MB** | Tổng các file sau khi nén gzip |
| NFR-04 content script | < 150 KB gzip | **79,4 KB** | gzip |

Giới hạn của số đo: chạy headless trên trang thử đơn giản, chưa tính thời gian vẽ khung hình. Trang thật nhiều nội dung vẫn cần thử tay ở T018.

17 test E2E gồm 8 luồng chính, 4 phép đo và 5 test bảo mật. Các luồng chính: hover và Kanji khi ngắt mạng, tắt theo tên miền, lưu từ, CSV, xóa nhiều, Side Panel và cache, các trạng thái lỗi, xác nhận riêng tư. Test không gọi AI thật: nguồn AI là máy chủ giả và DNS ra ngoài bị chặn.

## T030: lỗi tìm thấy và đã sửa

| # | Mức | Lỗi | Cách sửa |
|---|---|---|---|
| 1 | **Cao** | Đổi nhà cung cấp trong Cài đặt vẫn giữ key và endpoint cũ. Key Gemini bị gửi sang Groq, OpenRouter hoặc máy chủ Ollama; key Groq bị gửi tới endpoint Ollama đã nhập trước đó. | Đổi nguồn thì bỏ key và endpoint (`switchProvider`). Adapter cũng chặn: Ollama không bao giờ nhận key, Groq và OpenRouter chỉ dùng địa chỉ cố định. |
| 2 | **Cao** | Script của trang web bấm được nút trong popup (shadow root mở). Đã tái hiện: trang tự lưu từ vào sổ, và mượn một cú bấm bất kỳ của người dùng để gửi câu tùy ý tới AI bằng key của họ. | Bỏ qua mọi cú bấm, phím và chuột do script tạo ra (`isTrusted`). |
| 3 | Vừa | Đã đồng ý gửi câu tới một máy chủ Ollama thì đổi sang máy chủ khác không bị hỏi lại. Model `-cloud` của Ollama bị coi là cục bộ dù chạy trên ollama.com. Thẻ xác nhận ghi "Cục bộ" cho máy chủ ở xa. | Đổi nơi nhận thì hỏi lại; thẻ xác nhận ghi đúng tên máy chủ. |
| 4 | Thấp | CSV chưa chặn công thức viết bằng ký tự toàn độ rộng (＝ ＋ － ＠) và ô bắt đầu bằng xuống dòng. | Bổ sung vào `neutralizeCell`. |
| 5 | Chức năng | Việc khóa storage để bảo vệ key làm popup mất tiến trình nạp từ điển (FR-01). | Content script hỏi tiến trình qua `DICT_ENSURE`; nạp xong thì tự tra lại. |

Test hồi quy cho lỗi 1 và 2 đã được kiểm chứng: gỡ bản sửa ở giao diện thì test đỏ.

## T030: đã kiểm và đạt

- **Key:** content script không đọc được `storage.local`, `storage.session`, và không nhận sự kiện `onChanged`. Key chỉ đi trong header, không nằm trong URL, log, thông báo lỗi hay mã của content script.
- **Quyền:** chỉ `storage`, `unlimitedStorage`, `sidePanel`. Không có `web_accessible_resources` hay `externally_connectable`. Groq và OpenRouter là quyền tùy chọn.
- **Thông điệp:** background kiểm `sender.id`, kiểu và độ dài của mọi trường; URL chỉ nhận http(s); lỗi nội bộ không lộ chi tiết.
- **Đầu ra AI:** luôn hiện dạng chữ. Câu từ trang web được bọc thẻ để giảm khả năng chèn lệnh.
- **Gói npm lúc chạy:** `npm audit --omit=dev` không có lỗ hổng.

**Kết luận: không còn lỗi mức cao đã biết.**

Sau đó đã sửa thêm một điểm mức thấp: hướng dẫn Ollama trước đây dùng `OLLAMA_ORIGINS="chrome-extension://*"` (mở cho mọi extension, cú pháp không chạy trên Windows). Nay lệnh dùng đúng ID của JAHOVER và theo hệ điều hành.

## Còn lại, mức thấp

1. Trang web vẫn đọc được nội dung popup và nhận biết được extension, vì shadow root để mở. Popup chỉ chứa nghĩa của chữ có sẵn trên trang.
2. Trang độc hại có thể phủ lớp giả để lừa người dùng tự bấm nút. Side Panel luôn hiện câu đã gửi nên người dùng nhận ra được.
3. Sổ từ lưu nguyên URL, có thể kèm tham số nhạy cảm, và URL này đi theo file CSV.
