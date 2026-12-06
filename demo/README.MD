# LiveTube – bản demo giao diện (Phần 1: Frontend)

Demo trang livestream kiểu YouTube gồm **2 trang** và bộ giao diện **lọc bình luận rác**.
Chỉ dùng HTML / CSS / JavaScript thuần – **không cần cài đặt, không cần backend**.

## Chạy thử

Mở `index.html` (trang xem livestream) và `studio.html` (trang quản lý kênh) trong **cùng một trình duyệt**,
nên mở hai tab cạnh nhau để thấy chúng đồng bộ với nhau.
(Hoặc chạy `python3 -m http.server` trong thư mục `demo/` rồi vào `http://localhost:8000`.)

## Cấu trúc

```
demo/
├── index.html        Trang kênh livestream (người xem)
├── studio.html       Trang quản lý kênh (chủ kênh)
├── css/
│   ├── base.css      Biến màu, topbar, avatar, toast dùng chung
│   ├── watch.css     Giao diện trang xem live
│   └── studio.css    Giao diện trang Studio
└── js/
    ├── dom.js        Tiện ích DOM (tạo phần tử an toàn, toast, định dạng số/giờ)
    ├── store.js      Lớp dữ liệu (localStorage) – NƠI DUY NHẤT sẽ thay bằng API ở phần 2
    ├── viewer.js     Logic trang xem live
    └── studio.js     Logic trang Studio
docs/FILTER-DESIGN.md Nghiên cứu cách lọc link / spam / từ ngữ cho phần 2
```

## Trang kênh livestream (`index.html`)

* Khung video (cảnh mô phỏng), tiêu đề, kênh, **Đăng ký**, **Thích** (có hiệu ứng tim bay), Không thích, **Chia sẻ** (sao chép link).
* **Khung chat trực tiếp**: gửi bình luận (đếm ký tự, chọn emoji), thấy ngay bình luận của người khác,
  nút "↓ Tin nhắn mới", tin nhắn của **chủ kênh** có huy hiệu, **tin được ghim** hiện trên đầu khung chat.
* Chỉ hiển thị bình luận có trạng thái `visible`. Bình luận đang chờ duyệt hoặc đã xoá không hiện với người xem.
* Có người xem giả lập tự gửi bình luận mỗi vài giây để demo trông "live".

## Trang quản lý (`studio.html`)

| Mục | Chức năng |
|---|---|
| **Tổng quan** | Thống kê (người xem, lượt thích, tin nhắn, số tin chờ xem xét), sửa tiêu đề/mô tả live (hiện ngay trên trang xem), sơ đồ luồng kiểm duyệt |
| **Trò chuyện trực tiếp** | Danh sách tin nhắn theo tab *Tất cả / Chờ xem xét / Đã xoá*, tìm kiếm, **Duyệt / Xoá / Khôi phục / Ghim / Chặn người dùng**, nhãn lý do (Link lạ, Spam, Từ ngữ) |
| **Bộ lọc bình luận** | 3 bộ lọc bật/tắt được: **link lạ** (chế độ, domain tin cậy, link rút gọn/che giấu), **spam** (độ nhạy, 4 quy tắc), **từ ngữ** (hành động, nhận diện biến thể, danh sách từ khoá thêm/xoá) |
| **Người dùng bị chặn** | Xem và bỏ chặn |

**Công cụ demo** (ở mục Trò chuyện): bấm để tạo bình luận mẫu bình thường / chứa link / spam / từ bị chặn
rồi thử Duyệt, Xoá, Chặn và xem trang người xem thay đổi ra sao.

## Lưu ý quan trọng về phạm vi demo

* Dữ liệu lưu trong `localStorage` và đồng bộ giữa các tab cùng trình duyệt – **không** đồng bộ giữa các máy. Đó là việc của backend (phần 2).
* Cấu hình bộ lọc **được lưu nhưng chưa tự động áp dụng**: bình luận mới gửi từ trang xem luôn hiện.
  Các tin "bị giữ lại" trong demo là dữ liệu mẫu gắn nhãn thủ công. Cách lọc thật xem `docs/FILTER-DESIGN.md`.
* Xoá dữ liệu mẫu: nút **Đặt lại dữ liệu mẫu** trong Studio, hoặc xoá dữ liệu trang web.
