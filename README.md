# LiveTube - hệ thống kiểm duyệt bình luận Livestream

Đồ án môn Phát triển phần mềm mã nguồn mở của Nhóm 7. Hệ thống quản lý bài
đăng Livestream và hỗ trợ kiểm duyệt bình luận bằng mô hình phân loại spam.

## Kiến trúc mục tiêu

```mermaid
%%{init: {"theme": "base", "flowchart": {"htmlLabels": true, "curve": "linear"}, "themeVariables": {"fontSize": "17px"}}}%%
flowchart LR
    subgraph ROW1["LUỒNG XỬ LÝ"]
        direction LR
        U["NGƯỜI DÙNG<br/>Gửi bình luận"]
        PHP["ỨNG DỤNG PHP<br/>Quản lý bài đăng<br/>Kiểm duyệt bình luận"]
        AI["PYTHON / SWEN AI<br/>Phân loại spam<br/>Trả nhãn"]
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
| Giao diện web | Cho người xem gửi bình luận; cho người duyệt xem hàng chờ, lọc, duyệt, ẩn hoặc khôi phục |
| Ứng dụng PHP | Đầu mối của hệ thống, kiểm tra dữ liệu, gọi Python, lưu kết quả, thực hiện quyết định kiểm duyệt |
| Dịch vụ Python/SWEN AI | Nhận nội dung bằng JSON, sử dụng SWEN AI để phân loại spam và trả nhãn cho PHP |
| CSDL/kho dữ liệu | Lưu bài đăng, bình luận, nhãn, quyết định, lịch sử và kết quả kiểm tra |
| API dùng lại | Cho ứng dụng hoặc trang khác gửi bình luận và nhận trạng thái xử lý |

## Luồng xử lý

1. Quản trị viên tạo bài đăng; người dùng mở bài đăng và gửi bình luận không rỗng.
2. PHP xác thực `post_id`, nội dung và mã yêu cầu, sau đó lưu bình luận vào CSDL.
3. PHP gửi nội dung đến dịch vụ Python/SWEN AI qua hợp đồng JSON có giới hạn thời gian chờ.
4. SWEN AI/Python trả nhãn phân loại; PHP lưu nhãn và kết quả riêng khỏi quyết định của người duyệt.
5. Bình luận đạt ngưỡng nghi spam vào hàng chờ; bình luận hợp lệ được ghi nhận đã đăng.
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

- [Sơ đồ kiến trúc và phân công](docs/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md)
- [Phân công công việc](docs/PHAN-CONG-CONG-VIEC.md)

## Công nghệ mã nguồn mở

| Thành phần | Công nghệ đề xuất |
|---|---|
| Giao diện | HTML, CSS, JavaScript |
| Ứng dụng backend | PHP |
| Dịch vụ phân loại | Python và SWEN AI |
| CSDL | SQLite hoặc MySQL/MariaDB |
| Cách giao tiếp | HTTP và JSON |
| Quản lý mã nguồn | Git |

Nhóm thống nhất công nghệ CSDL cụ thể trước khi triển khai; công nghệ vẫn phải
đạt yêu cầu lưu trữ bền vững, truy vấn có tham số và truy vết lịch sử.
Các thư viện và công cụ bổ sung được sử dụng trong mã nguồn phải có bản quyền
cho phép sử dụng, sửa đổi và phân phối.

## Yêu cầu dữ liệu và kiểm duyệt

- Lưu bài đăng, bình luận, nhãn phân loại, trạng thái hiện tại và lịch sử quyết định.
- Tách nhãn do Python tạo ra khỏi quyết định cuối của người duyệt.
- Nhận dữ liệu bình luận tiếng Việt có nhãn từ nguồn được phép chia sẻ.
- Có dữ liệu bình luận hợp lệ chứa liên kết để tránh chặn nhầm.
- Ghi người xử lý, thời điểm, lý do, trạng thái trước và trạng thái sau.
- Tạo truy vấn thống kê số bình luận chờ, đã duyệt, bị ẩn, spam bỏ lọt và hợp lệ bị giữ nhầm.
- Đảm bảo retry không tạo bản ghi bình luận trùng bằng mã yêu cầu/idempotency key.

## Chạy hệ thống

README này mô tả hệ thống mục tiêu của đề tài. Chương trình PHP, dịch vụ Python
và schema CSDL phải được bổ sung trong repository theo các module tương ứng
trước khi có lệnh khởi chạy chính thức.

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

Phần PHP + Python mục tiêu chưa có ứng dụng chạy được nên chưa có lệnh cài đặt
hoặc khởi chạy riêng. Sẽ bổ sung hướng dẫn khi mã nguồn và công nghệ lưu trữ
được thống nhất.

## Cấu trúc repository

```text
.
|-- .agents/skills/       Skills phát triển, kiểm thử, moderation, docs, Git, review, security
|-- demo/                 Ứng dụng livestream và Studio chạy bằng Node.js
|-- docs/
|   |-- FILTER-DESIGN.md
|   |-- PHAN-CONG-CONG-VIEC.md
|   `-- SO-DO-KIEN-TRUC-VA-PHAN-CONG.md
|-- demo/                 Mẫu giao diện minh hoạ
`-- README.md
```

Các thư mục PHP, Python, CSDL và migration/seed sẽ được thêm theo phần bàn giao
khi triển khai hệ thống mục tiêu.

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

- [Thiết kế bộ lọc](docs/FILTER-DESIGN.md)
- [Phân công công việc](docs/PHAN-CONG-CONG-VIEC.md)
- [Sơ đồ kiến trúc và phân công](docs/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md)
