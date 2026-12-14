# Phân công đề tài chính thức - nhóm 4 người

## Mục tiêu

Xây dựng hệ thống kiểm duyệt bình luận livestream hoàn chỉnh trên nền
Node.js, JavaScript và SQLite, có tài khoản, phân quyền, lưu trữ dữ liệu,
hai luồng kiểm duyệt và tích hợp mô hình/thuật toán ML/AI. Mỗi người chịu
trách nhiệm một miền sản phẩm, nhưng tất cả phải tham gia tích hợp và review.

Repository demo hiện tại chỉ là nền tham chiếu. Không xem demo JSON/SSE hiện có
hoặc bình luận mẫu trong Studio là kiến trúc chính thức. Khi chuyển sang phiên
bản chính thức, cần tạo module/API/database rõ ràng thay cho các state demo.

## Kiến trúc mục tiêu

| Thành phần | Công nghệ/vai trò đề xuất |
|---|---|
| Frontend | HTML/CSS/JavaScript hoặc framework được nhóm thống nhất trước; giao diện người xem và Studio |
| Backend | Node.js; API REST; xác thực phiên/đăng nhập; phân quyền |
| Dữ liệu | SQLite, migration/schema, truy vấn tham số hóa |
| Kiểm duyệt | Rule-based filter kết hợp mô hình ML/AI mở; điểm tin cậy và lý do |
| Đồng bộ | REST, SSE/WebSocket hoặc cơ chế đồng bộ được thống nhất |
| Kiểm thử | Kiểm thử API, classifier, database, luồng UI và smoke test |
| Triển khai lớp học | Chạy localhost/LAN; không mô tả là production nếu thiếu HTTPS và vận hành bảo mật |

Thư viện mới phải là mã nguồn mở, được ghi trong `package.json` và được nhóm
thống nhất trước. Ví dụ: ONNX Runtime hoặc TensorFlow.js cho mô hình; driver
SQLite Node.js mã nguồn mở như `better-sqlite3` hoặc `sqlite3`.

## Bốn nhóm công việc chính

| Thành viên | Tỷ lệ mục tiêu | Trách nhiệm chính | Sản phẩm bắt buộc |
|---|---:|---|---|
| **Mạc Đức Thắng - Người xem & giao diện người dùng** | ~25% | Đăng ký/đăng nhập ở giao diện; trang livestream; gửi bình luận; hiển thị bình luận visible; thông báo trạng thái; responsive và accessibility | Các trang/thành phần người xem; xử lý session phía UI; loading, lỗi và dữ liệu rỗng; tài liệu luồng người dùng |
| **Nguyễn Việt Hoàng - Backend, xác thực & phân quyền** | ~25% | Tài khoản; đăng nhập/đăng xuất; role viewer/moderator/admin; middleware bảo vệ API; thao tác duyệt; API bình luận và Studio | Route/controller/service; xác thực server-side; middleware authorization; API contract; tài liệu API và luồng bảo mật |
| **Nguyễn Trung Kiên - Cơ sở dữ liệu & pipeline dữ liệu** | ~25% | ERD; migration/schema SQLite; user, comment, moderation result, action log, stream, model result; seed và backup; truy vấn thống kê | Schema/migration; repository truy vấn tham số hóa; ERD; seed dataset; truy vấn dashboard và nhật ký kiểm duyệt |
| **Cao Minh Hưng - ML/AI moderation, chất lượng & đặc tả** | ~25% | Thu thập/chuẩn bị dữ liệu; rule filter; mô hình phân loại bình luận; inference; ngưỡng tin cậy; tự động gợi ý held/removed; kiểm thử classifier | Dataset nguồn và quy trình tiền xử lý; script huấn luyện/inference; model artifact có license; precision/recall/F1 và confusion matrix; tài liệu quyết định |

## Phân rã công việc theo module

### Thành viên A - Frontend

- Màn hình đăng ký, đăng nhập và hồ sơ người dùng cơ bản.
- Trang livestream và nhập bình luận.
- Trang moderator Studio: hàng đợi, chi tiết bình luận, nút duyệt/xóa/khôi phục.
- Dashboard đơn giản: số bình luận và tỷ lệ visible/held/removed.
- Hiển thị user-controlled content bằng text, không dùng HTML không kiểm soát.
- Smoke test desktop/mobile, keyboard, lỗi mạng và dữ liệu rỗng.

### Thành viên B - Backend/API

- Thiết kế API users/auth/comments/moderation/actions/settings.
- Password hashing an toàn, session/cookie hoặc token theo quyết định nhóm.
- Middleware xác thực và phân quyền; không dựa hoàn toàn vào giao diện.
- Server-side validation; giới hạn kích thước request và độ dài nội dung.
- Ghi `before_state`, `after_state`, moderator, thời gian và lý do vào action log.
- Lỗi có mã rõ ràng, không trả stack trace hoặc secret cho client.

### Thành viên C - Database và dữ liệu

- Thiết kế bảng: `users`, `comments`, `moderation_results`,
  `moderation_actions`, `streams`, `settings`, `model_runs` hoặc tên tương
  đương đã thống nhất.
- Migration có thể tạo lại database và seed tài khoản/demo có mật khẩu test.
- Truy vấn tham số hóa; bật foreign key và index phù hợp.
- Thống kê visible/held/removed theo khoảng thời gian và người duyệt.
- Chính sách backup, reset demo và giới hạn dữ liệu lưu trữ.

### Thành viên D - Rule và ML/AI

- Tách thuật toán khỏi dữ liệu cấu hình và tệp database.
- Chuẩn hóa tiếng Việt, link, spam, duplicate và từ chặn.
- Huấn luyện hoặc chạy inference; lưu kết quả, model version, confidence và reason.
- Rule có ưu tiên; kết quả con người có thể ghi đè ML.
- Không coi ML là quyết định cuối; held và removed cần quy tắc/quy trình xác định.
- Báo cáo metric trên tập train/test riêng, tránh chỉ báo kết quả trên training data.

## Luồng tích hợp bắt buộc

```text
Người dùng gửi bình luận
  -> API xác thực và validate
  -> lưu comment trạng thái pending
  -> rule-based + model phân tích
  -> lưu moderation_result và trạng thái gợi ý
  -> moderator xem hàng đợi nếu held
  -> moderator duyệt/xóa/khôi phục
  -> ghi moderation_action và broadcast cập nhật
  -> người xem chỉ nhận comment visible
```

Server là nguồn tin cậy cho trạng thái cuối. Frontend không được tự khai báo
và hiển thị một bình luận là đã được duyệt nếu server chưa xác nhận.

## Milestones

| Tuần | Mốc công việc | Người dẫn chính |
|---|---|---|
| 1 | Use case, ERD, API contract, role và quy ước Git | Toàn nhóm |
| 2 | Account/session; khung giao diện; schema/migration; baseline rule/model | A/B/C/D |
| 3 | API comment; lưu moderation result; luồng Studio cơ bản | B/C/D |
| 4 | ML/rule end-to-end; tích hợp frontend; dashboard và action log | A/B/C/D |
| 5 | Kiểm thử tích hợp, sửa lỗi, đánh giá mô hình, tối ưu bảo mật cơ bản | Toàn nhóm |
| 6 | Rà soát báo cáo, demo, thuyết trình và checkpoint lỗi | Toàn nhóm |

## Ranh giới và quy tắc Git

- Mỗi thành viên làm trên branch riêng theo task nhỏ.
- Không sửa database schema, API contract hoặc trạng thái chung khi chưa thông
  báo cả nhóm; thay đổi contract cần review từ ít nhất một người khác.
- Một pull request nên sửa một miền: frontend, backend, database hoặc model.
- Reviewer của PR không được là tác giả chính; cần chạy test trước khi merge.
- Không commit secret, dataset nhạy cảm, model license không rõ hoặc thư mục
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

1. Viewer đăng ký/đăng nhập và gửi bình luận hợp lệ.
2. Server lưu bình luận và chạy rule/ML để tạo kết quả kiểm duyệt.
3. Bình luận visible được xem công khai; held chỉ có trong hàng đợi; removed ẩn khỏi người xem.
4. Moderator/admin có quyền duyệt, xóa, khôi phục hoặc chặn/bỏ chặn user.
5. Dữ liệu còn tồn tại sau restart và được truy vấn bằng SQLite.
6. Hành động moderator có nhật ký trước/sau, người thực hiện, thời gian và lý do.
7. Có test cho auth, API, database, rule, ML và luồng giao diện.
8. Có metric mô hình trên tập test và ghi rõ giới hạn của mô hình.
9. README cập nhật công nghệ, lệnh chạy, tài khoản demo, migration và test.
