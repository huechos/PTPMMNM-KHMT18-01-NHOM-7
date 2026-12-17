# LiveTube - hệ thống kiểm duyệt bình luận Livestream

Đồ án môn Phát triển phần mềm mã nguồn mở của Nhóm 7. Hệ thống quản lý bài
đăng Livestream và hỗ trợ kiểm duyệt bình luận bằng mô hình phân loại spam.

## Mục lục

- [Kiến trúc và tình trạng triển khai](#kiến-trúc-và-tình-trạng-triển-khai)
- [Chạy hệ thống](#chạy-hệ-thống)
- [Cấu trúc repository](#cấu-trúc-repository)
- [Tiêu chí nghiệm thu](#tiêu-chí-nghiệm-thu)
- [Tài liệu](#tài-liệu)

## Kiến trúc và tình trạng triển khai

```mermaid
%%{init: {"theme": "base", "flowchart": {"htmlLabels": true, "curve": "linear"}, "themeVariables": {"fontSize": "17px"}}}%%
flowchart LR
    subgraph ROW1["LUỒNG XỬ LÝ"]
        direction LR
        U["NGƯỜI DÙNG<br/>Gửi bình luận"]
        PHP["ỨNG DỤNG PHP<br/>Quản lý bài đăng<br/>Kiểm duyệt bình luận"]
        AI["PYTHON / QWEN / SWEN AI<br/>Phân loại bình luận<br/>Trả nhãn"]
        U -->|"Web"| PHP
        PHP <-->|"JSON"| AI
    end

    subgraph ROW2["CSDL VÀ TÍCH HỢP"]
        direction LR
        DB["CSDL / KHO TỆP<br/>Bài đăng, bình luận<br/>Nhãn, quyết định, lịch sử"]
        API["API DÙNG LẠI<br/>Cho trang khác<br/>Gửi và nhận trạng thái"]
    end

    PHP <-->|"SQL"| DB
    DB -->|"Cho API"| API
    PHP -->|"Kết quả"| API

    classDef blue fill:#DBEAFE,stroke:#2563EB,stroke-width:2px,color:#1E3A5F
    classDef orange fill:#FFEDD5,stroke:#EA580C,stroke-width:2px,color:#7C2D12
    classDef purple fill:#F3E8FF,stroke:#9333EA,stroke-width:2px,color:#581C87
    classDef green fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D

    class U blue
    class PHP,API orange
    class AI purple
    class DB green
```

## Thành phần hệ thống

| Thành phần | Vai trò |
|---|---|
| Frontend React/Vite | Viewer, Studio và tích hợp PHP API tùy chọn cho bài/bình luận |
| Demo Node.js | Ứng dụng tham chiếu độc lập với UI HTML, JSON state và SSE |
| Backend PHP/MySQL | API bài đăng, bình luận, phân loại, kiểm duyệt và lịch sử |
| Python/Qwen AI | Dịch vụ Qwen cục bộ nằm trong `ai-service/`; lần đầu bật sẽ tự cài thư viện và tải model vào cache máy |

Frontend, PHP API và Node demo nằm trong các thư mục riêng. Chế độ PHP của
frontend đồng bộ bình luận/kiểm duyệt; các tương tác chưa có endpoint vẫn là
prototype cục bộ.

## Luồng xử lý

1. Quản trị viên tạo bài đăng; người dùng mở bài đăng và gửi bình luận không rỗng.
2. PHP xác thực `post_id`, nội dung và mã yêu cầu, sau đó lưu bình luận vào CSDL.
3. PHP gửi nội dung đến classifier đã chọn qua JSON có giới hạn thời gian chờ:
   Python mặc định hoặc Qwen cục bộ do moderator bật trong Studio.
4. PHP lưu nhãn phân loại riêng khỏi quyết định người duyệt. Qwen `clean` có thể
   được đăng; `offensive`/`hate` được giữ chờ để người duyệt xem.
5. Bình luận bị đánh dấu spam hoặc có nội dung đáng ngờ vào hàng chờ; bình luận
   hợp lệ theo classifier được ghi nhận đã đăng.
6. Người duyệt xem nội dung gốc, chọn **Cho đăng** hoặc **Ẩn bình luận**, đồng thời nhập lý do.
7. PHP ghi trạng thái trước/sau, người xử lý, thời điểm và lý do; người có quyền có thể khôi phục quyết định.
8. Khi Python lỗi hoặc quá thời gian chờ, PHP giữ bình luận trong hàng chờ để thử lại hoặc xử lý thủ công.

## Phân công

| Thành viên | Vai trò |
|---|---|
| Mạc Đức Thắng | Giao diện người dùng, trang bài đăng, form bình luận, hàng chờ kiểm duyệt và trải nghiệm desktop/mobile |
| Nguyễn Việt Hoàng | Ứng dụng PHP, nghiệp vụ API, xác thực dữ liệu, phân quyền, retry/idempotency và lịch sử quyết định |
| Nguyễn Trung Kiên | CSDL mở/kho dữ liệu, schema, truy vấn thống kê và kiểm tra toàn vẹn dữ liệu |
| Cao Minh Hưng | Dịch vụ Python và SWEN AI, API phân loại JSON, ngưỡng phân loại, kiểm thử và báo cáo đánh giá |

Chi tiết trách nhiệm và tiêu chí nghiệm thu:

- [Sơ đồ kiến trúc và ranh giới module](docs/architecture/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md)
- [Phân công công việc](docs/team/PHAN-CONG-CONG-VIEC.md)

## Công nghệ mã nguồn mở

| Thành phần | Công nghệ đề xuất |
|---|---|
| Giao diện | React, Vite, HTML, CSS, JavaScript |
| Ứng dụng backend | PHP |
| Dịch vụ phân loại | Python và SWEN AI |
| CSDL | MySQL/MariaDB |
| Cách giao tiếp | HTTP và JSON |
| Quản lý mã nguồn | Git |

Backend PHP hiện dùng MySQL/MariaDB với PDO, truy vấn tham số hóa và lịch sử
quyết định khi chạy chế độ chính thức; có thể dùng chế độ PHP file-backed để
thử giao diện và luồng kiểm duyệt trước khi tạo MySQL. Các thư viện và công cụ
bổ sung được sử dụng trong mã nguồn phải có bản quyền cho phép sử dụng, sửa đổi
và phân phối.
Mã dịch vụ Qwen được lưu trong repository; trọng số model được tải từ Hugging
Face theo giấy phép của model và không commit vì dung lượng lớn.

## Yêu cầu dữ liệu và kiểm duyệt

- Lưu bài đăng, bình luận, nhãn phân loại, trạng thái hiện tại và lịch sử quyết định.
- Tách nhãn do Python tạo ra khỏi quyết định cuối của người duyệt.
- Nhận dữ liệu bình luận tiếng Việt có nhãn từ nguồn được phép chia sẻ.
- Có dữ liệu bình luận hợp lệ chứa liên kết để tránh chặn nhầm.
- Ghi người xử lý, thời điểm, lý do, trạng thái trước và trạng thái sau.
- Tạo truy vấn thống kê số bình luận chờ, đã duyệt, bị ẩn, spam bỏ lọt và hợp lệ bị giữ nhầm.
- Đảm bảo retry không tạo bản ghi bình luận trùng bằng mã yêu cầu/idempotency key.

## Chạy hệ thống

Backend PHP và schema MySQL mục tiêu hiện nằm trong `php/`; hướng dẫn cài đặt,
cấu hình, API JSON và contract kết nối Python có tại [php/README.md](php/README.md).
Dịch vụ Python/SWEN AI vẫn là module riêng cần được tích hợp theo contract đó.

Thư mục `demo/` là mẫu giao diện Livestream dùng để minh hoạ luồng người xem,
Studio và kiểm duyệt trong lúc xây dựng đề tài. Mẫu này không phải kiến trúc
của hệ thống PHP/Python/CSDL mục tiêu và không thay thế phần backend chính.

Nếu cần xem mẫu minh hoạ hiện có:

```powershell
cd demo
npm start
```

Sau đó:

- Trang người xem: <http://localhost:3000>
- Trang Studio mẫu: <http://localhost:3000/studio.html>

Dùng `Ctrl+C` trong terminal để dừng server. Không cần chạy `npm install` cho
bản demo hiện tại. Hướng dẫn chi tiết, cấu hình server và lưu ý khi truy cập
từ thiết bị khác nằm trong [demo/README.MD](demo/README.MD).

Để thử nhanh không cần CSDL, bật PHP demo mode theo
[php/README.md](php/README.md); mode này tự tạo dữ liệu ảo dạng JSON trong
`php/storage/demo-state.json`. Khi cần lưu bằng MySQL, cấu hình theo cùng tài
liệu, chạy migration rồi khởi động PHP built-in server.
Frontend React có chế độ PHP API tùy chọn. Trong chế độ này, moderator có thể
bật Qwen trong Studio; lần đầu lưu cấu hình, Vite tự tạo môi trường Python,
cài thư viện và tải model cục bộ. Cần Python 3.10–3.13, Internet và nhiều GB
dung lượng trống. Xem [hướng dẫn PHP/Qwen](php/README.md) và [dịch vụ AI](ai-service/README.md).
Demo Node.js vẫn là ứng dụng riêng và không gọi Qwen.

## Cấu trúc repository

```text
.
|-- .agents/skills/       Skills phát triển, kiểm thử, moderation, docs, Git, review, security
|-- demo/                 Ứng dụng livestream và Studio chạy bằng Node.js
|-- frontend/             Frontend React/Vite
|-- php/                  Backend PHP, API, schema MySQL và integration checks
|-- ai-service/           Dịch vụ Qwen cục bộ và cài đặt tự động khi bật AI
|-- docs/
|   |-- architecture/    Kiến trúc và ranh giới module
|   |-- moderation/      Quy tắc kiểm duyệt
|   |-- team/            Phân công và nghiệm thu
|   `-- README.md        Chỉ mục tài liệu
`-- README.md
```

Contract PHP–Qwen và các giới hạn cài đặt được mô tả trong
[php/README.md](php/README.md) và [ai-service/README.md](ai-service/README.md).

## Tiêu chí nghiệm thu

1. Quản trị viên tạo bài đăng; người dùng gửi được bình luận không rỗng.
2. PHP lưu bình luận đúng bài đăng và gọi Python bằng JSON.
3. Python trả nhãn; PHP lưu nhãn và trạng thái chờ hoặc đã đăng.
4. Người duyệt lọc hàng chờ và thực hiện Cho đăng/Ẩn kèm lý do.
5. Hệ thống lưu lịch sử quyết định và cho khôi phục bình luận giữ nhầm.
6. CSDL cung cấp thống kê chờ/đã duyệt/ẩn và số liệu đánh giá phân loại.
7. API cho trang khác gửi bình luận và nhận trạng thái mà không lộ dữ liệu không được phép.
8. Khi Python lỗi, bình luận không bị mất; hệ thống cho thử lại hoặc xử lý thủ công.

## Tài liệu liên quan

- [Chỉ mục tài liệu](docs/README.md)
- [Thiết kế bộ lọc](docs/moderation/FILTER-DESIGN.md)
- [Phân công công việc](docs/team/PHAN-CONG-CONG-VIEC.md)
- [Sơ đồ kiến trúc và phân công](docs/architecture/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md)
- [Hướng dẫn frontend](frontend/README.md)
- [Hướng dẫn PHP API](php/README.md)
- [Hướng dẫn demo Node.js](demo/README.MD)
