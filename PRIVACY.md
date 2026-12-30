# Chính sách quyền riêng tư · JAHOVER

*Cập nhật: 30/12/2026 · Phiên bản 0.2.0 · English summary at the end.*

## Tóm tắt
- **Không telemetry, không máy chủ trung gian, không tài khoản.** JAHOVER không gửi lịch sử duyệt web, từ bạn tra hay nội dung trang cho tác giả.
- Từ điển, Sổ từ và cache ngữ pháp nằm **cục bộ** trong IndexedDB của trình duyệt. Cài đặt và API key nằm trong `chrome.storage.local`.
- Dữ liệu chỉ rời máy khi **bạn chủ động** bấm phân tích ngữ pháp bằng AI: câu bạn chọn (≤ 500 ký tự) được gửi tới nhà cung cấp bạn đã chọn (Google Gemini, Groq, OpenRouter) hoặc tới Ollama chạy trên máy bạn. Lần đầu có thẻ xác nhận; gói miễn phí của một số nhà cung cấp có thể dùng dữ liệu để cải thiện mô hình.
- Dịch nhanh dùng Chrome Translator API chạy trên máy, không gửi dữ liệu ra ngoài.

## Quyền trong `manifest.json`
| Quyền | Vì sao cần |
| :--- | :--- |
| `storage`, `unlimitedStorage` | Lưu cài đặt, Sổ từ, cache 500 câu và từ điển 25.657 mục cục bộ. |
| `sidePanel` | Hiện Side Panel phân tích ngữ pháp. |
| `activeTab` | Toolbar Popup đọc tên miền của tab hiện tại để bật/tắt theo trang. Không dùng quyền `tabs`, không đọc lịch sử. |
| Content script trên mọi trang (`<all_urls>`) | Tra từ offline khi bạn rê chuột/bôi đen. Content script **không có mã gọi AI và không đọc được API key**. |
| `host_permissions`: `generativelanguage.googleapis.com` | Gọi Google Gemini khi bạn chọn nguồn này. |
| `optional_host_permissions`: Groq, OpenRouter, `localhost:11434`, `127.0.0.1:11434` | Chỉ xin khi bạn chọn nhà cung cấp tương ứng (Ollama cục bộ, Groq, OpenRouter). |

## API key
Lưu cục bộ, chỉ gửi trong header HTTP tới đúng nhà cung cấp đã chọn. Đổi nhà cung cấp thì phải nhập key mới. Trang web và content script không truy cập được key.

## Dữ liệu trong Sổ từ
Mỗi từ lưu kèm câu ngữ cảnh và URL nguồn. URL luôn được **lược `?query` và `#hash`** (chỉ giữ tên miền + đường dẫn). Sao lưu JSON/CSV là tệp bạn tự tải về; extension không tự tải lên đâu cả.

## Xóa dữ liệu
Trang Cài đặt có nút xóa riêng: cache ngữ pháp, Sổ từ, API key. Gỡ extension sẽ xóa toàn bộ dữ liệu cục bộ.

## English summary
JAHOVER has no telemetry, no backend and no accounts. The dictionary, saved words and grammar cache stay in your browser. Data leaves your device only when you explicitly request AI grammar analysis: the selected sentence (≤ 500 chars) is sent to the provider you chose (Gemini, Groq, OpenRouter, or local Ollama). API keys are stored locally and are unreachable from web pages and content scripts. `activeTab` is used only by the toolbar popup to read the current tab's hostname; the `tabs` permission is not requested.
