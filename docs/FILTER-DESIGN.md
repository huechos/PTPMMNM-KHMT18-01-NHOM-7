# Thiết kế bộ lọc bình luận LiveTube

## Mục tiêu

Bộ lọc chạy hoàn toàn phía frontend/demo và cũng được áp dụng lại trên Node.js server. Mục tiêu là giữ trải nghiệm phản hồi nhanh, đồng thời có quy tắc nhất quán giữa hai môi trường.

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
