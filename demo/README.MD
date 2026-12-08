# LiveTube – demo livestream

LiveTube là ứng dụng demo giao diện livestream, gồm trang xem dành cho người xem và trang Studio dành cho chủ kênh. Khi chạy qua Node.js, ứng dụng dùng Server-Sent Events (SSE) để đồng bộ bình luận, trạng thái kiểm duyệt, thông tin livestream và cấu hình giữa các trình duyệt kết nối cùng máy chủ.

> Khung video là hình minh hoạ tĩnh, không phát video hoặc âm thanh trực tiếp.

## Yêu cầu

- Node.js đã được cài đặt.
- Không cần cài thêm package.

## Khởi chạy

Mở terminal tại thư mục `demo/` và chạy:

```bash
npm start
```

Trên Windows, server sẽ cố gắng mở trang người xem và trang Studio trong trình duyệt mặc định. Nếu không tự mở (hoặc đang dùng hệ điều hành khác), truy cập:

- Trang người xem: <http://localhost:3000>
- Studio: <http://localhost:3000/studio.html>

Liên kết **Quản lý kênh** chỉ hiển thị khi mở trang người xem trên máy chủ bằng `localhost`. Người xem truy cập qua địa chỉ mạng chỉ thấy trang xem; trang Studio và các thao tác quản lý vẫn bị máy chủ từ chối.

Để người xem trong cùng mạng truy cập, dùng địa chỉ IP mạng được in trong terminal. Nếu dùng Radmin VPN, chọn địa chỉ có nhãn Radmin VPN, ví dụ `http://26.x.x.x:3000`.

Server mặc định lắng nghe trên mọi giao diện mạng tại cổng `3000`. Giữ terminal chạy trong suốt buổi demo. Nếu thiết bị khác không kết nối được, kiểm tra chúng có cùng mạng và cho phép Node.js nhận kết nối qua Windows Firewall.

Có thể tuỳ chỉnh máy chủ bằng biến môi trường:

| Biến | Giá trị mặc định | Mục đích |
|---|---|---|
| `PORT` | `3000` | Cổng HTTP |
| `HOST` | `0.0.0.0` | Địa chỉ máy chủ lắng nghe |
| `OPEN_BROWSER` | Mở trình duyệt trên Windows | Đặt thành `0` để không tự mở trang |
| `LIVETUBE_STATE_PATH` | `demo/.livetube-state.json` | Đường dẫn tệp lưu dữ liệu |

## Chức năng

### Trang người xem (`index.html`)

- Xem thông tin buổi livestream minh hoạ, đăng ký kênh, thích và sao chép liên kết.
- Gửi bình luận, chọn emoji và ghim tin nhắn được chủ kênh duyệt.
- Nhập tên hiển thị; tên được lưu trong trình duyệt đang dùng.
- Chỉ hiển thị bình luận có trạng thái được duyệt (`visible`).

### Trang quản lý (`studio.html`)

- Xem thống kê demo và chỉnh tiêu đề, mô tả livestream.
- Tìm, duyệt, xoá, khôi phục, ghim bình luận và chặn/bỏ chặn người dùng.
- Cấu hình các tuỳ chọn bộ lọc link, spam và từ khoá.
- Tạo bình luận mẫu để thử giao diện kiểm duyệt hoặc đặt lại dữ liệu demo.

## Lưu ý về dữ liệu và kiểm duyệt

- Khi chạy bằng `npm start`, trạng thái được lưu trong `.livetube-state.json` và tiếp tục tồn tại sau khi khởi động lại server. Thời lượng livestream bắt đầu lại từ `00:00:00` mỗi lần server khởi động. Có thể đổi vị trí lưu bằng `LIVETUBE_STATE_PATH`.
- Nếu mở các trang trực tiếp bằng file HTML, ứng dụng dùng `localStorage` của trình duyệt và không đồng bộ giữa các máy. Trang người xem sẽ tạo bình luận giả lập để minh hoạ hoạt động.
- Khi chạy qua server, người xem truy cập bằng địa chỉ mạng có thể xem và gửi bình luận; các thay đổi được đồng bộ thời gian thực.
- Studio và các thao tác quản lý chỉ dành cho máy đang chạy server (`localhost`). Các bộ lọc hiện chỉ lưu cấu hình, **chưa tự động áp dụng** vào bình luận. Bình luận chờ duyệt được tạo sẵn hoặc gắn nhãn bởi công cụ demo.
- Đây là ứng dụng demo, chưa có đăng nhập, xác thực chủ kênh hoặc mã hoá HTTPS. Không triển khai trên mạng công cộng hoặc dùng với dữ liệu nhạy cảm.

## Cấu trúc thư mục

```text
demo/
├── server.js         HTTP server, API, SSE và lưu trạng thái
├── package.json      Lệnh npm start
├── index.html        Trang xem livestream
├── studio.html       Trang quản lý kênh
├── css/
│   ├── base.css      Kiểu dáng dùng chung
│   ├── watch.css     Giao diện trang xem
│   └── studio.css    Giao diện Studio
└── js/
    ├── dom.js        Tiện ích DOM, thông báo và định dạng
    ├── store.js      Lưu trữ cục bộ và giao tiếp với API
    ├── viewer.js     Tương tác trang người xem
    └── studio.js     Tương tác trang quản lý
```
