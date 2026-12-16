# LiveTube - hệ thống kiểm duyệt bình luận Livestream

Đồ án môn Phát triển phần mềm mã nguồn mở của Nhóm 7. Hệ thống quản lý bài
đăng Livestream và hỗ trợ kiểm duyệt bình luận bằng mô hình phân loại spam.

## Kiến trúc mục tiêu

```mermaid
%%{init: {"theme": "base", "flowchart": {"htmlLabels": true, "curve": "basis"}, "themeVariables": {"fontSize": "18px"}}}%%
flowchart TB
    subgraph USER["LUỒNG NGƯỜI DÙNG"]
        direction LR
        U["NGƯỜI DÙNG<br/>Gửi bình luận"]
        UI["GIAO DIỆN WEB<br/>Xem bài và hàng chờ"]
        U -->|"Web"| UI
    end

    subgraph CORE["XỬ LÝ CHÍNH"]
        direction LR
        PHP["ỨNG DỤNG PHP<br/>Quản lý bài đăng<br/>Kiểm duyệt bình luận"]
        AI["PYTHON / AI<br/>Phân loại spam<br/>Trả nhãn"]
        UI -->|"Gửi / nhận trạng thái"| PHP
        PHP <-->|"JSON"| AI
    end

    subgraph DATA["DỮ LIỆU VÀ TÍCH HỢP"]
        direction LR
        DB["CSDL / KHO TỆP<br/>Bài đăng, bình luận<br/>Nhãn, quyết định, lịch sử"]
        DATASET["DỮ LIỆU HUẤN LUYỆN<br/>Bình luận tiếng Việt<br/>Có nhãn và liên kết"]
        API["API DÙNG LẠI<br/>Cho trang khác<br/>Gửi và kiểm tra bình luận"]
        DATASET -->|"Nạp dữ liệu"| DB
    end

    PHP <-->|"SQL"| DB
    PHP -->|"Cung cấp trạng thái"| API

    classDef blue fill:#DBEAFE,stroke:#2563EB,stroke-width:2px,color:#1E3A5F
    classDef orange fill:#FFEDD5,stroke:#EA580C,stroke-width:2px,color:#7C2D12
    classDef purple fill:#F3E8FF,stroke:#9333EA,stroke-width:2px,color:#581C87
    classDef green fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D

    class U,UI blue
    class PHP,API orange
    class AI purple
    class DB,DATASET green
```

## Thành phần hệ thống

| Thành phần | Vai trò |
|---|---|
| Giao diện web | Cho người xem gửi bình luận; cho người duyệt xem hàng chờ, lọc, duyệt, ẩn hoặc khôi phục |
| Ứng dụng PHP | Đầu mối của hệ thống, kiểm tra dữ liệu, gọi Python, lưu kết quả, thực hiện quyết định kiểm duyệt |
| Dịch vụ Python/AI | Nhận nội dung bằng JSON, sử dụng mô hình AI để phân loại spam và trả nhãn cho PHP |
| CSDL | Lưu bền bài đăng, bình luận, nhãn phân loại, quyết định, lịch sử và mã yêu cầu |
| Dữ liệu huấn luyện | Bình luận tiếng Việt có nhãn, gồm cả bình luận hợp lệ có liên kết |
| API dùng lại | Cho ứng dụng hoặc trang khác gửi bình luận và nhận trạng thái xử lý |

## Luồng xử lý

1. Quản trị viên tạo bài đăng; người dùng mở bài đăng và gửi bình luận không rỗng.
2. PHP xác thực `post_id`, nội dung và mã yêu cầu, sau đó lưu bình luận vào CSDL.
3. PHP gửi nội dung đến dịch vụ Python/AI qua hợp đồng JSON có giới hạn thời gian chờ.
4. Mô hình AI/Python trả nhãn phân loại; PHP lưu nhãn và kết quả riêng khỏi quyết định của người duyệt.
5. Bình luận đạt ngưỡng nghi spam vào hàng chờ; bình luận hợp lệ được ghi nhận đã đăng.
6. Người duyệt xem nội dung gốc, chọn **Cho đăng** hoặc **Ẩn bình luận**, đồng thời nhập lý do.
7. PHP ghi trạng thái trước/sau, người xử lý, thời điểm và lý do; người có quyền có thể khôi phục quyết định.
8. Khi Python lỗi hoặc quá thời gian chờ, PHP giữ bình luận trong hàng chờ để thử lại hoặc xử lý thủ công.

## Phân công

| Thành viên | Vai trò |
|---|---|
| Mạc Đức Thắng | Giao diện người dùng, trang bài đăng, form bình luận, hàng chờ kiểm duyệt và trải nghiệm desktop/mobile |
| Nguyễn Việt Hoàng | Ứng dụng PHP, nghiệp vụ API, xác thực dữ liệu, phân quyền, retry/idempotency và lịch sử quyết định |
| Nguyễn Trung Kiên | CSDL mở/kho dữ liệu, schema, nhập dữ liệu có nhãn, truy vấn thống kê và kiểm tra toàn vẹn dữ liệu |
| Cao Minh Hưng | Dịch vụ Python và AI, API phân loại JSON, mô hình/ngưỡng phân loại, tập kiểm thử, false positive/false negative và báo cáo đánh giá |

Chi tiết trách nhiệm và tiêu chí nghiệm thu:

- [Sơ đồ kiến trúc và phân công](docs/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md)
- [Phân công công việc](docs/PHAN-CONG-CONG-VIEC.md)

## Công nghệ mã nguồn mở

| Thành phần | Công nghệ đề xuất |
|---|---|
| Giao diện | HTML, CSS, JavaScript |
| Ứng dụng backend | PHP |
| Dịch vụ phân loại | Python và mô hình AI |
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

Xem [hướng dẫn demo minh hoạ](demo/README.MD) để biết chỉ các chức năng của mẫu.

## Cấu trúc repository

```text
.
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
