# Thiết kế bộ lọc bình luận LiveTube

## Mục tiêu

Bộ lọc luật của demo chạy phía frontend và được áp dụng lại trên Node.js server.
Chế độ PHP có thêm bộ phân loại Qwen tùy chọn để nhận diện bình luận tiếng Việt
có sắc thái xúc phạm. Đây là hai luồng riêng: Node.js tiếp tục dùng luật; PHP
gọi classifier phía server và lưu nhãn riêng với quyết định moderator.

## Ba lớp lọc

### 1. Lọc đường liên kết

- Chuẩn hoá `http://`, `https://`, `www.` và tên domain.
- Hỗ trợ domain tin cậy, ví dụ `youtube.com` và `youtu.be`.
- Cảnh báo hoặc giữ lại link rút gọn như `bit.ly`, `tinyurl.com`, `t.co`.
- Nhận diện link che giấu như `hxxp://`, `abc[dot]com`, `abc dot com` và `abc.com`.
- Nếu bật whitelist, domain nằm ngoài danh sách sẽ bị giữ lại chờ duyệt.

### 2. Lọc tin nhắn spam

- Chuẩn hoá chữ không dấu và ký tự thay thế để phát hiện một số biến thể.
- Tỉ lệ mức nhạy: thấp 5 lần lặp, vừa 3 lần, cao 2 lần.
- Tùy chọn phát hiện ký tự kéo dài, viết toàn bộ bằng chữ hoa và gửi dồn dập trong 10 giây.
- Ngưỡng gửi dồn dập: thấp 7 tin, vừa 5 tin, cao 3 tin.

### 3. Lọc từ ngữ

- Chuẩn hoá chữ không dấu, khoảng trắng và ký tự thay thế.
- Tùy chọn nhận diện biến thể như `c.a .đ.ộ`, `k1ếm t1ền`.
- Có thể giữ lại để chủ kênh duyệt hoặc ẩn ngay.

## Quyết định

Mỗi bình luận đi qua link → spam → từ ngữ. Tin đầu tiên trúng quy tắc quyết định trạng thái:

- `visible`: hiển thị cho mọi người xem.
- `held`: chỉ hiện trong Studio để chủ kênh duyệt hoặc xoá.
- `removed`: ẩn khỏi trang xem.

## Qwen trong chế độ PHP

- Moderator có thể bật/tắt Qwen trong phần quản lý livestream và chọn mức
  **Nghiêm**, **Cân bằng** hoặc **Thoáng**. Cấu hình được lưu trong MySQL và
  áp dụng cho bình luận mới cùng các lần thử phân loại lại.
- Qwen trả `safe`, `impolite` hoặc `insult`; PHP lưu lần lượt thành `clean`,
  `offensive` hoặc `hate`. Qwen không trả điểm tin cậy, nên không tạo điểm giả.
- Bình luận `clean` được đăng; `offensive`/`hate` được giữ ở trạng thái chờ.
  Moderator vẫn là người đưa ra quyết định cuối cùng; AI không tự ẩn bình luận.
- Nếu Qwen lỗi, quá thời gian chờ hoặc không nhận được nội dung trong giới hạn
  2000 ký tự, PHP giữ bình luận trong hàng chờ và hiển thị lỗi để xử lý thủ công.
- Qwen được gọi từ PHP tới dịch vụ cục bộ trên `127.0.0.1`; không mở dịch vụ
  model trực tiếp ra mạng. Cấu hình Qwen không thay đổi bộ lọc Node.js demo.
