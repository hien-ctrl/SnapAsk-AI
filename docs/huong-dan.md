# SnapAsk AI 1.2.0

Chụp một vùng trong phần đang hiển thị của tab và hỏi Gemini, OpenAI, Claude, Groq hoặc OpenRouter. Tiện ích dùng Manifest V3, yêu cầu Chrome hoặc trình duyệt nền Chromium từ phiên bản 106.

## Cập nhật bản đã cài

1. Giữ nguyên đường dẫn thư mục tiện ích cũ.
2. Mở `coccoc://extensions`, `chrome://extensions` hoặc `edge://extensions` và bật chế độ nhà phát triển.
3. Bấm **Tải lại** trên thẻ SnapAsk AI. Làm mới trang web đang dùng nếu còn giao diện cũ.

Tránh gỡ tiện ích khi cập nhật để giữ các key và tùy chọn đã lưu. Tệp ZIP chỉ chứa mã nguồn và biểu tượng.

## Cài lần đầu

1. Giải nén nếu dùng ZIP. Mở trang quản lý tiện ích và bật chế độ nhà phát triển.
2. Chọn **Tải tiện ích đã giải nén** và trỏ đến thư mục chứa `manifest.json`.
3. Mở SnapAsk AI → **API & Model** → **+ Thêm key**. Chọn đúng nhà cung cấp trước khi dán key.
4. Chọn **Tải model từ API**, ưu tiên model hỗ trợ ảnh mà tài khoản có quyền sử dụng. Danh sách gợi ý và bộ lọc tên không đảm bảo mọi model đều nhận ảnh.
5. Bấm **Kiểm tra** nếu muốn thử một yêu cầu văn bản ngắn, sau đó **Lưu key**. Kiểm tra và gửi câu hỏi có thể phát sinh phí API.

## Hỏi song song 2 AI

Chế độ này mặc định tắt. Bạn có thể chọn hai dịch vụ khác nhau hoặc hai model khác nhau của một dịch vụ.

1. Trong **API & Model**, thêm key cho từng dịch vụ muốn dùng. Bạn có thể lấy key tại [Groq](https://console.groq.com/keys) và [OpenRouter](https://openrouter.ai/settings/keys).
2. Trong **Chụp & Gửi**, chọn AI chính, bật **Hỏi song song 2 AI** rồi chọn **AI bên phải**. Lần đầu, chế độ chỉ được lưu sau khi chọn đủ hai bên. Ví dụ, chọn Groq Qwen 3.8 27B bên trái và OpenRouter Free Router bên phải.
3. Chụp như bình thường. Ảnh đầu tiên, lời nhắc hệ thống và câu hỏi được gửi riêng đến cả hai AI. Mỗi bên có thể phát sinh phí và tiêu hao hạn mức riêng. Câu trả lời của bên này không được đưa vào hội thoại bên kia.
4. Bấm tên model phía trên từng cột để thay đổi lựa chọn. Mỗi cột cuộn và sao chép riêng. **Thử lại** chỉ gửi lại bên bị lỗi. Nút dừng chung và thao tác đóng khung sẽ hủy cả hai yêu cầu đang chạy.
5. Tắt **Hỏi song song 2 AI** và chụp lại để quay về một AI. Nếu key thứ hai bị xóa hoặc hai lựa chọn trùng nhau, tiện ích tắt chế độ song song.

## Nhãn FREE

**FREE** cho biết có gói miễn phí hoặc giá API bằng 0 trong dữ liệu model. Nhãn này không kiểm tra số dư, hạn mức còn lại hoặc gói tài khoản. Dùng key của gói trả phí vẫn có thể bị tính tiền. Các model không có nhãn có thể chưa có đủ dữ liệu giá.

- [Gemini](https://ai.google.dev/gemini-api/docs/pricing) và [Groq](https://console.groq.com/docs/rate-limits) dùng danh sách model có gói miễn phí đã đối chiếu khi phát hành.
- [OpenRouter Free Router](https://openrouter.ai/openrouter/free) tự chọn model miễn phí phù hợp với từng yêu cầu. Dữ liệu có thể được chuyển qua OpenRouter đến nhà cung cấp xử lý. Dùng **Tải model từ API** để cập nhật danh sách model đọc ảnh và [thông tin giá](https://openrouter.ai/docs/api/api-reference/models/get-models).
- Không có cơ chế tự chuyển sang key khác nếu một bên hết hạn mức.

## Sử dụng

- Nhấn **Alt + X** hoặc bấm biểu tượng tiện ích và chọn **Chụp vùng màn hình ngay**. Kéo chọn vùng có chiều rộng và chiều cao ít nhất 12 pixel. Đổi phím trong **Chụp & Gửi** nếu trùng phím tắt khác.
- Mặc định bạn được xem trước ảnh. Chọn một prompt mẫu hoặc gõ câu hỏi. **Enter** gửi, **Shift + Enter** xuống dòng. Chế độ **Gửi ngay khi thả chuột** gửi ảnh ngay khi cắt xong.
- Bấm vào ảnh để phóng to. Kéo thanh tiêu đề để di chuyển khung. Bấm ô tên model để đổi key hoặc model.
- Bấm nút hình vuông để dừng câu trả lời. Bấm ra ngoài hoặc nhấn **Esc** để kết thúc phiên. Nếu đang xem ảnh lớn hoặc chọn model, Esc đóng lớp đó trước.
- **Gửi lại ảnh khi hỏi tiếp** mặc định bật. Tắt trong **Chụp & Gửi** để các lượt sau dựa vào văn bản khi đã có câu trả lời thành công. Chụp lại nếu muốn AI đọc lại ảnh. Thay đổi có hiệu lực với phiên chụp mới.
- Phiên dài gửi kèm lượt hỏi đáp hoàn tất đầu tiên và tối đa 8 lượt hoàn tất gần nhất. Các lượt bị dừng hoặc lỗi không đi vào ngữ cảnh. Nội dung cũ vẫn hiển thị đến khi đóng phiên.

## Quyền và dữ liệu

Tiện ích tải giao diện theo thao tác chụp, dùng `activeTab`, `scripting` và `storage`. Tiện ích gọi API tại `generativelanguage.googleapis.com`, `api.openai.com`, `api.anthropic.com`, `api.groq.com` và `openrouter.ai`.

Ảnh phần tab đang hiển thị được xử lý trên máy. Khi gửi, AI nhận ảnh đã cắt, lời nhắc và ngữ cảnh cần thiết. Đổi key trong lúc chat có thể chuyển ngữ cảnh sang tài khoản khác. Hãy đóng phiên và chụp lại nếu muốn bắt đầu riêng biệt. Tiện ích không ghi lịch sử chat vào kho cài đặt. Nhà cung cấp AI có chính sách lưu dữ liệu và tính phí riêng. Hủy yêu cầu không thu hồi được dữ liệu đã gửi.

API key nằm trong `chrome.storage.local` của hồ sơ trình duyệt, không có lớp mã hóa riêng của SnapAsk. Chỉ các trang nội bộ của tiện ích và tiến trình nền được đọc kho này. Khung chat dùng Shadow DOM đóng để hạn chế truy cập từ trang web. Tránh nhập thông tin nhạy cảm trên trang không tin cậy.

## Khi gặp lỗi

- Dấu **!** trên biểu tượng báo chụp không thành công. Di chuột lên biểu tượng để xem chi tiết. Giữ nguyên tab cho tới khi vùng chọn xuất hiện.
- Trang hệ thống, cửa hàng tiện ích và một số trình xem PDF chặn giao diện chụp. Với tệp cục bộ, kiểm tra **Cho phép truy cập URL tệp** trong chi tiết tiện ích.
- Nếu model báo lỗi quyền, hãy kiểm tra nhà cung cấp, key và danh sách model. Nếu bị giới hạn tốc độ, đợi rồi thử lại.
- Nếu mất kết nối, phần trả lời đã nhận vẫn hiển thị. Bấm **Thử lại** để gửi lại yêu cầu. Nếu vừa đổi key trong cài đặt, hãy bắt đầu phiên chụp mới.

## Mã nguồn

- `background.js` quản lý quyền đọc cài đặt, chụp đúng tab, gọi AI và hủy yêu cầu.
- `content.js` hiển thị vùng chọn, cắt ảnh, quản lý chat và cập nhật dần câu trả lời.
- `popup.html`, `popup.css`, `popup.js` dùng chung cho popup và trang cài đặt.
- `lib/config.js` chứa cấu hình mặc định. `lib/providers.js` kết nối năm API. `lib/markdown-math.js` hiển thị Markdown và các công thức LaTeX cơ bản trên máy.
