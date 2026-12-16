# Phân công đề tài chính thức - nhóm 4 người

## Mục tiêu

Xây dựng hệ thống quản lý bài đăng và kiểm duyệt bình luận: ứng dụng web PHP
gọi dịch vụ Python bằng JSON để phân loại spam, lưu dữ liệu và quyết định vào
CSDL/kho tệp, cung cấp API để trang khác có thể dùng lại. Mỗi người chịu trách
nhiệm một miền sản phẩm, nhưng tất cả phải tham gia tích hợp và review.

Repository demo hiện tại chỉ là nền tham chiếu. Không xem demo JSON/SSE hiện có
hoặc bình luận mẫu trong Studio là kiến trúc chính thức. Khi chuyển sang phiên
bản chính thức, cần tạo module/API/database rõ ràng thay cho các state demo.

## Kiến trúc mục tiêu

| Thành phần | Công nghệ/vai trò đề xuất |
|---|---|
| Giao diện | Web responsive cho bài đăng, gửi bình luận và hàng chờ kiểm duyệt |
| Backend | PHP; quản lý bài/bình luận, hàng chờ, quyết định và API dùng lại |
| Phân loại | Dịch vụ Python tích hợp AI; PHP gửi nội dung bằng JSON, Python/AI trả nhãn spam |
| Dữ liệu | CSDL SQL hoặc kho tệp do nhóm thống nhất; lưu bài, bình luận, nhãn, quyết định và lịch sử |
| Dữ liệu đánh giá | Bình luận tiếng Việt được phép chia sẻ, có nhãn và gồm nội dung hợp lệ có liên kết |
| Kiểm thử | API PHP, contract Python, lỗi/time-out/retry, dữ liệu, hàng chờ và UI/UX |
| Triển khai lớp học | Chạy localhost/LAN; không mô tả là production nếu thiếu HTTPS và vận hành bảo mật |

Thư viện và runtime phải là mã nguồn mở, được ghi trong hướng dẫn cài đặt tương
ứng và được nhóm thống nhất trước. PHP/Python/CSDL là kiến trúc mục tiêu; demo
hiện tại trong `demo/` vẫn chạy bằng Node.js và không cần package bổ sung.

## Bốn nhóm công việc chính

| Thành viên | Tỷ lệ mục tiêu | Trách nhiệm chính | Sản phẩm bắt buộc |
|---|---:|---|---|
| **Mạc Đức Thắng - Giao diện web** | ~25% | Bài đăng và form gửi bình luận; từ chối bình luận trống; hiển thị chờ/đã đăng; hàng chờ lọc theo bài/thời gian/trạng thái; nút “Cho đăng”, “Ẩn bình luận”; responsive, accessibility và thông báo | Viewer/moderator UI; loading/lỗi/rỗng; keyboard/mobile checks; giao diện giữ bộ lọc sau khi duyệt |
| **Nguyễn Việt Hoàng - Ứng dụng PHP và API** | ~25% | Quản lý bài mẫu; validate và gắn bình luận đúng bài; gọi Python qua JSON; lưu kết quả; quyền duyệt; sửa quyết định và lịch sử trước/sau; API dùng lại; timeout và retry không trùng | PHP routes/services; API contract; authorization; error handling; idempotency; tài liệu API |
| **Nguyễn Trung Kiên - CSDL/kho tệp và dữ liệu** | ~25% | Lược đồ lưu bài, bình luận, nhãn, kết quả, quyết định, lịch sử và mã yêu cầu; nhập tập dữ liệu có nhãn; thống kê chờ/đã duyệt/ẩn và lỗi phân loại | ERD/schema hoặc cấu trúc kho tệp; seed; truy vấn thống kê; tập dữ liệu tiếng Việt có nguồn/nhãn |
| **Cao Minh Hưng - Dịch vụ Python, AI và đánh giá** | ~25% | Triển khai mô hình AI hoặc dịch vụ AI; endpoint phân loại spam; contract JSON; tập đánh giá riêng; thử nội dung hợp lệ có liên kết và quảng cáo lặp; đo spam bỏ lọt/hợp lệ bị giữ nhầm; phối hợp định nghĩa fallback | Dịch vụ Python/AI; contract; cấu hình ngưỡng; tập kiểm thử có nhãn; báo cáo chỉ số và hướng dẫn chạy |

## Phân rã công việc theo module

### Mạc Đức Thắng - Giao diện web

- Trang danh sách/chi tiết bài đăng; form bình luận gắn đúng bài.
- Hàng chờ có bộ lọc và nút “Cho đăng”, “Ẩn bình luận”; giữ bộ lọc sau thao tác.
- Hiển thị kết quả chỉ sau khi backend xác nhận lưu thành công.
- Bình luận hiển thị như văn bản; hỗ trợ responsive, keyboard và trạng thái rỗng/lỗi.

### Nguyễn Việt Hoàng - PHP/API

- Tạo/quản lý bài mẫu; từ chối bình luận trống và kiểm tra `post_id`.
- Gửi comment tới Python bằng JSON, lưu nhãn và trạng thái.
- Khi Python lỗi/time-out: giữ comment ở hàng chờ, báo rõ lỗi, cho thử lại hoặc duyệt tay.
- Dùng idempotency key để retry không sinh bình luận trùng.
- Kiểm tra quyền; ghi trạng thái trước/sau, người duyệt, thời gian và lý do.
- Cung cấp API để trang mẫu khác gửi bình luận và nhận trạng thái.

### Nguyễn Trung Kiên - CSDL/Dữ liệu

- Lưu bài đăng, bình luận, nhãn classifier, quyết định moderator và lịch sử riêng biệt.
- Ràng buộc bình luận với bài đăng; hỗ trợ tìm kiếm theo bài/thời gian/trạng thái.
- Chuẩn bị dữ liệu tiếng Việt có nhãn, có nội dung hợp lệ kèm liên kết và nguồn cho phép.
- Thống kê số chờ/đã duyệt/ẩn; hỗ trợ tính spam bỏ lọt và nội dung hợp lệ bị giữ nhầm.

### Cao Minh Hưng - Python/AI/Phân loại

- Cung cấp mô hình AI và API JSON phân loại spam; không tự ghi quyết định duyệt vào kho dữ liệu.
- Chuẩn hóa dữ liệu đầu vào, chọn/chạy mô hình AI, định nghĩa ngưỡng và trả nhãn kèm điểm tin cậy.
- Ghi rõ mô hình AI, nguồn dữ liệu huấn luyện và điều kiện sử dụng khi mô hình/dịch vụ được tích hợp.
- Không gửi dữ liệu nhạy cảm hoặc bí mật sang dịch vụ AI bên ngoài.
- Kiểm tra nội dung hợp lệ có liên kết không bị mặc định xem là spam.
- Báo cáo tập test riêng, số spam bỏ lọt và số nội dung hợp lệ bị giữ nhầm.
- Phối hợp PHP để lỗi dịch vụ/time-out được chuyển thành trạng thái chờ.

## Luồng tích hợp bắt buộc

```text
Người dùng gửi bình luận + post_id + mã yêu cầu
  -> PHP từ chối nội dung trống và lưu comment gắn bài (chống trùng)
  -> PHP gửi nội dung JSON tới Python phân loại spam
  -> PHP lưu nhãn; Python lỗi/time-out thì giữ trạng thái chờ và báo lỗi
  -> Moderator lọc hàng chờ, xem nội dung gốc, cho đăng/ẩn kèm lý do
  -> lưu quyết định và lịch sử trước/sau, người xử lý, thời điểm
  -> trang bài đăng/API dùng lại nhận trạng thái mới sau khi lưu
```

PHP là nguồn tin cậy cho trạng thái cuối. Giao diện chỉ phản ánh kết quả sau khi
backend xác nhận thao tác đã được lưu thành công.

## Milestones

| Tuần | Mốc công việc | Người dẫn chính |
|---|---|---|
| 1 | Use case, trạng thái, ERD/kho tệp, contract PHP-Python và quy ước Git | Toàn nhóm |
| 2 | Bài đăng + giao diện; lưu bình luận/nhãn; dịch vụ Python baseline | Mạc Đức Thắng / Nguyễn Việt Hoàng / Nguyễn Trung Kiên / Cao Minh Hưng |
| 3 | Gọi Python qua JSON; hàng chờ; quyết định và lịch sử | Nguyễn Việt Hoàng / Nguyễn Trung Kiên / Cao Minh Hưng |
| 4 | API dùng lại; thống kê; retry/fallback; hoàn thiện giao diện | Toàn nhóm |
| 5 | Kiểm thử tích hợp, lỗi/time-out, ca demo và báo cáo metric | Toàn nhóm |
| 6 | Rà soát báo cáo, demo, thuyết trình và checkpoint lỗi | Toàn nhóm |

## Ranh giới và quy tắc Git

- Mỗi thành viên làm trên branch riêng theo task nhỏ.
- Không sửa database schema, API contract hoặc trạng thái chung khi chưa thông
  báo cả nhóm; thay đổi contract cần review từ ít nhất một người khác.
- Một pull request nên sửa một miền: frontend, PHP/API, dữ liệu hoặc Python.
- Reviewer của PR không được là tác giả chính; cần chạy test trước khi merge.
- Không commit secret, dữ liệu không được phép chia sẻ, thư viện không rõ giấy phép hoặc thư mục
  build/dependencies.
- Mỗi PR có mục tiêu, test đã chạy, ảnh hưởng database/API và cách rollback.

## Cách cân bằng đóng góp

- Không dùng số dòng code hoặc số commit làm thước đo duy nhất.
- Tính đóng góp theo: task hoàn thành, review, bug/thử nghiệm, kiểm thử, tài liệu
  và phần demo có thể trình bày.
- Chia task con mỗi tuần để mục tiêu ~25/25/25/25; nếu một phần khó hơn, điều
  chỉnh bằng thêm test, tài liệu, API contract hoặc báo cáo thay vì để một người
  làm toàn bộ dự án.
- Mỗi người lưu bằng chứng: branch/PR, test log, ảnh giao diện, query, metric
  hoặc hình ERD/API.
- Cuối giai đoạn, nhóm tổng hợp danh mục đóng góp và báo cáo rõ ai chịu trách
  nhiệm miền nào.

## Danh mục chấp nhận đề tài

Hệ thống được xem là hoàn thành khi:

1. Quản trị viên tạo được bài mẫu; người dùng gửi bình luận không rỗng và bình
   luận được gắn đúng bài, có trạng thái chờ hoặc đã đăng.
2. PHP gửi nội dung tới Python bằng JSON và lưu kết quả; nội dung nghi spam vào
   hàng chờ, Python lỗi/time-out vẫn giữ bình luận ở trạng thái chờ.
3. Hàng chờ lọc theo bài, thời gian, trạng thái; xem nội dung gốc; có nút “Cho
   đăng” và “Ẩn bình luận”; quyết định có lý do và cập nhật sau khi lưu.
4. Người có quyền sửa/khôi phục quyết định và xem lịch sử trạng thái trước/sau,
   người xử lý, thời điểm, lý do.
5. Có API để trang mẫu khác gửi bình luận và nhận trạng thái.
6. Có thống kê số chờ/đã duyệt/ẩn; trên tập có nhãn báo spam bỏ lọt và nội dung
   hợp lệ bị giữ nhầm.
7. Ca demo “Tài liệu buổi 2 ở link này” và quảng cáo lặp chạy được; nội dung hợp
   lệ bị giữ có thể được duyệt và quyết định mới xuất hiện trong nhật ký.
8. Retry sau lỗi Python giữ dữ liệu đã lưu và không tạo bản ghi trùng.
9. Giao diện responsive, thao tác bàn phím được, thông báo đang xử lý/lỗi/rỗng;
   dữ liệu tiếng Việt được phép chia sẻ và nội dung hiển thị an toàn dạng văn bản.
