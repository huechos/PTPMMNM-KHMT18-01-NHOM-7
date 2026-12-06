# LiveTube – demo livestream

Demo trang livestream kiểu YouTube gồm **trang xem livestream** và **trang quản lý kênh**.
Server Node.js tích hợp phục vụ hai trang và đồng bộ bình luận, trạng thái duyệt,
thông tin livestream và cấu hình giữa các thiết bị bằng Server-Sent Events.

## Chạy thử

1. Cài Node.js.
2. Mở terminal tại thư mục `demo/` và chạy `npm start`.
3. Server tự mở trang livestream và trang quản lý trong trình duyệt mặc định.
   Nếu không tự mở, vào `http://localhost:3000` và `http://localhost:3000/studio.html`.
4. Người xem kết nối cùng Radmin VPN mở địa chỉ IP Radmin được in trong terminal,
   ví dụ `http://26.x.x.x:3000`.

Máy chủ lắng nghe trên mọi giao diện mạng. Nếu máy khác không kết nối được, cho phép
Node.js nhận kết nối đến trên Windows Firewall và kiểm tra hai máy đang cùng mạng Radmin VPN.
Giữ cửa sổ terminal chạy trong suốt buổi livestream. Dữ liệu được lưu trong
`.livetube-state.json` và giữ lại khi khởi động lại server.

## Cấu trúc

```
demo/
├── server.js         HTTP server, API, đồng bộ thời gian thực và lưu dữ liệu
├── package.json      Lệnh npm start (không cần cài package)
├── index.html        Trang kênh livestream (người xem)
├── studio.html       Trang quản lý kênh (chủ kênh)
├── css/
│   ├── base.css      Biến màu, topbar, avatar, toast dùng chung
│   ├── watch.css     Giao diện trang xem live
│   └── studio.css    Giao diện trang Studio
└── js/
    ├── dom.js        Tiện ích DOM (tạo phần tử an toàn, toast, định dạng số/giờ)
    ├── store.js      Lớp dữ liệu (API server khi chạy qua npm start)
    ├── viewer.js     Logic trang xem live
    └── studio.js     Logic trang Studio
docs/FILTER-DESIGN.md Nghiên cứu cách lọc link / spam / từ ngữ cho phần 2
```

## Trang kênh livestream (`index.html`)

* Khung video (cảnh mô phỏng), tiêu đề, kênh, **Đăng ký**, **Thích** (có hiệu ứng tim bay), Không thích, **Chia sẻ** (sao chép link).
* **Khung chat trực tiếp**: gửi bình luận (đếm ký tự, chọn emoji), thấy ngay bình luận của người khác,
  nút "↓ Tin nhắn mới", tin nhắn của **chủ kênh** có huy hiệu, **tin được ghim** hiện trên đầu khung chat.
* Người xem tự nhập tên hiển thị; tên được lưu riêng trên trình duyệt của từng máy.
* Chỉ hiển thị bình luận có trạng thái `visible`. Bình luận đang chờ duyệt hoặc đã xoá không hiện với người xem.
* Khi mở trực tiếp bằng file, có người xem giả lập tự gửi bình luận. Khi chạy server, bình luận
  được gửi bởi người dùng thực kết nối cùng server.

## Trang quản lý (`studio.html`)

| Mục | Chức năng |
|---|---|
| **Tổng quan** | Thống kê (người xem, lượt thích, tin nhắn, số tin chờ xem xét), sửa tiêu đề/mô tả live (hiện ngay trên trang xem), sơ đồ luồng kiểm duyệt |
| **Trò chuyện trực tiếp** | Danh sách tin nhắn theo tab *Tất cả / Chờ xem xét / Đã xoá*, tìm kiếm, **Duyệt / Xoá / Khôi phục / Ghim / Chặn người dùng**, nhãn lý do (Link lạ, Spam, Từ ngữ) |
| **Bộ lọc bình luận** | 3 bộ lọc bật/tắt được: **link lạ** (chế độ, domain tin cậy, link rút gọn/che giấu), **spam** (độ nhạy, 4 quy tắc), **từ ngữ** (hành động, nhận diện biến thể, danh sách từ khoá thêm/xoá) |
| **Người dùng bị chặn** | Xem và bỏ chặn |

**Công cụ demo** (ở mục Trò chuyện): bấm để tạo bình luận mẫu bình thường / chứa link / spam / từ bị chặn
rồi thử Duyệt, Xoá, Chặn và xem trang người xem thay đổi ra sao.

## Lưu ý về phạm vi demo

* Mọi người truy cập cùng địa chỉ server sẽ thấy bình luận mới và thay đổi kiểm duyệt theo thời gian thực.
  Trang quản lý chỉ truy cập được trên máy chủ qua `localhost`; người xem trên VPN chỉ xem và bình luận.
* Đây vẫn là ứng dụng demo: chưa có đăng nhập hoặc mã hoá kết nối.
  Tên hiển thị không phải tài khoản xác thực và người dùng có thể tự đổi tên.
* Cấu hình bộ lọc **được lưu nhưng chưa tự động áp dụng**: bình luận mới gửi từ trang xem luôn hiện.
  Các tin "bị giữ lại" trong demo là dữ liệu mẫu gắn nhãn thủ công. Cách lọc thật xem `docs/FILTER-DESIGN.md`.
* Đặt lại dữ liệu: nút **Đặt lại dữ liệu mẫu** trong Studio.
