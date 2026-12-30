# SnapAsk AI

**Chụp một vùng trên trang web, đặt câu hỏi và đối chiếu hai cách trả lời.** SnapAsk AI gửi phần ảnh bạn chọn đến mô hình có khả năng đọc ảnh. Bạn có thể hỏi tiếp trong khung nổi, chuyển mô hình hoặc so sánh hai phản hồi độc lập.

**[Tải SnapAsk AI 1.2.0](https://github.com/hien-ctrl/SnapAsk-AI/releases/download/v1.2.0/SnapAsk-AI-1.2.0.zip)** · [Hướng dẫn chi tiết](docs/huong-dan.md) · Chromium 106 trở lên · Manifest V3

![Hai cột kết quả cho cùng một câu hỏi minh họa trong môi trường kiểm thử](docs/compare.png)

## Chuẩn bị và cài đặt

Bạn cần khóa API của ít nhất một nhà cung cấp và quyền sử dụng mô hình nhận ảnh. Gói chat trên web và quyền gọi API có thể được tính phí riêng.

| Nhà cung cấp | Trang quản lý khóa |
| --- | --- |
| Google Gemini | [Google AI Studio](https://aistudio.google.com/apikey) |
| OpenAI | [OpenAI Platform](https://platform.openai.com/api-keys) |
| Claude | [Anthropic Console](https://console.anthropic.com/settings/keys) |
| Groq | [Groq Console](https://console.groq.com/keys) |
| OpenRouter | [OpenRouter Keys](https://openrouter.ai/settings/keys) |

1. Tải và giải nén gói tiện ích. Mở `chrome://extensions`, `edge://extensions` hoặc `coccoc://extensions`.
2. Bật **Chế độ dành cho nhà phát triển** → **Tải tiện ích đã giải nén**. Chọn thư mục có `manifest.json`.
3. Mở **SnapAsk AI → API & Model → + Thêm key**. Chọn dịch vụ đã cấp khóa, nhập khóa và chọn **Tải model từ API**.
4. Chọn mô hình nhận ảnh. Dùng **Kiểm tra** để thử kết nối bằng văn bản rồi chọn **Lưu key**. Một phép thử thành công vẫn cần được kiểm tra thêm bằng ảnh thực tế.

## Hỏi lần đầu

1. Mở trang tài liệu, nhấn **Alt + X** rồi kéo chọn vùng chứa câu hỏi. Mỗi chiều của vùng chọn cần ít nhất 12 pixel.
2. Kiểm tra ảnh xem trước. Thử nhập “Hãy giải thích từng bước trong phép biến đổi này” rồi nhấn **Enter**. Dùng **Shift + Enter** để xuống dòng.
3. Theo dõi kết quả ngay trong khung nổi. Hỏi thêm về chi tiết chưa rõ, bấm nút dừng nếu muốn ngắt phản hồi hoặc **Esc** để đóng.

Trong **Chụp & Gửi**, tùy chọn **Gửi ngay khi thả chuột** bỏ qua bước xem trước. Để kiểm tra nội dung ảnh trước mỗi lần gửi, hãy giữ tùy chọn này ở trạng thái tắt.

### So sánh hai mô hình

Trong **Chụp & Gửi**, chọn AI chính, bật **Hỏi song song 2 AI** và chọn **AI bên phải**. Hai cột có lịch sử riêng. Bạn có thể sao chép hoặc thử lại từng bên. Khi chỉ cần một kết quả, tắt chế độ song song rồi chụp lại.

## Quyền riêng tư và chi phí

- `activeTab` và `scripting` cho phép chụp tab hiện tại và hiển thị giao diện. Ảnh được cắt trên máy. Khi gửi, nhà cung cấp nhận vùng ảnh, lời nhắc và ngữ cảnh liên quan. Chế độ song song tạo hai yêu cầu độc lập.
- Khóa nằm trong `chrome.storage.local` của hồ sơ trình duyệt. SnapAsk AI không mã hóa riêng kho này. Chỉ nhập khóa trong cài đặt tiện ích. Không đưa khóa vào mã nguồn, ảnh chụp hoặc báo lỗi.
- Nhãn **FREE** mang tính tham khảo. Kiểm tra hạn mức của tài khoản trước khi dùng. Tùy chọn **Gửi lại ảnh khi hỏi tiếp** có thể làm tăng lượng dữ liệu và chi phí.

## Khắc phục nhanh

Nếu **Alt + X** bị trùng, thử nút **Chụp vùng màn hình ngay** trong tiện ích. Một số trang hệ thống hoặc trình xem PDF chặn thao tác chụp. Nếu chỉ nhận được phản hồi văn bản, hãy kiểm tra quyền truy cập mô hình nhận ảnh và tải lại danh sách mô hình.

Xem [cách cập nhật, xử lý lỗi API và cấu trúc mã nguồn](docs/huong-dan.md).
