# Sơ đồ kiến trúc hệ thống và phân công vai trò

Tài liệu này mô tả hai phạm vi: kiến trúc **demo hiện tại** đã có trong repository
và kiến trúc **mục tiêu** của đồ án chính thức.

## 1. Kiến trúc demo hiện tại

```mermaid
flowchart LR
    Viewer["Trang người xem<br/>index.html + viewer.js"]
    Studio["Trang Studio<br/>studio.html + studio.js"]
    Store["LiveTube Store<br/>store.js"]
    Server["Node.js HTTP/SSE Server<br/>server.js"]
    Filter["Bộ lọc demo<br/>Link - Spam - Từ ngữ"]
    State["Tệp trạng thái<br/>.livetube-state.json"]
    Cache["localStorage<br/>Cache trình duyệt"]

    Viewer -->|"GET /api/state"| Server
    Viewer -->|"POST /api/action"| Server
    Viewer <-->|"SSE /api/events"| Server
    Studio -->|"GET /api/state"| Server
    Studio -->|"POST /api/action"| Server
    Studio <-->|"SSE /api/events"| Server

    Viewer --- Store
    Studio --- Store
    Store <-->|"Cache"| Cache
    Store -->|"Gửi đồng bộ"| Server

    Server -->|"Phân loại bình luận"| Filter
    Filter -->|"visible / held / removed"| Server
    Server <-->|"Đọc / ghi"| State
```

Luồng hiện tại:

```mermaid
sequenceDiagram
    actor Viewer as Người xem
    participant UI as Trang người xem
    participant API as Node.js API
    participant Filter as Rule filter
    actor Moderator as Chủ kênh / Studio

    Viewer->>UI: Nhập và gửi bình luận
    UI->>API: POST /api/action (addComment)
    API->>Filter: Phân loại link, spam, từ ngữ
    Filter-->>API: Trạng thái visible/held/removed
    API-->>UI: Cập nhật trạng thái
    API-->>Moderator: Đồng bộ qua SSE
    Moderator->>API: Duyệt / xoá / khôi phục / chặn
    API-->>UI: Broadcast bình luận visible
```

Giới hạn của demo:

- Chưa có đăng ký, đăng nhập và xác thực người dùng thực.
- Studio chỉ cho phép truy cập từ máy chạy server.
- Dữ liệu chính lưu bằng JSON, chưa có SQLite.
- Không có action log và mô hình ML/AI hoàn chỉnh.
- Bộ lọc rule đang chạy đồng thời ở frontend và server làm lớp tham chiếu.

## 2. Kiến trúc mục tiêu

| Màu | Thành viên | Nhóm nhiệm vụ |
|---|---|---|
| Xanh dương | **Mạc Đức Thắng** | Luồng người dùng và giao diện web |
| Cam | **Nguyễn Việt Hoàng** | Ứng dụng PHP, nghiệp vụ kiểm duyệt và API |
| Xanh lá | **Nguyễn Trung Kiên** | CSDL/kho tệp, dữ liệu và thống kê |
| Tím | **Cao Minh Hưng** | Dịch vụ Python, tích hợp AI, phân loại spam và đánh giá |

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

### Luồng dữ liệu và kiểm duyệt

1. Quản trị viên tạo bài đăng mẫu; người dùng mở bài và gửi bình luận gắn với
   đúng `post_id`. Ứng dụng từ chối nội dung trống ở phía server.
2. PHP lưu yêu cầu/bình luận trước khi gọi dịch vụ Python bằng JSON; Python trả
   nhãn phân loại. Kết quả phân loại được lưu riêng với quyết định hiển thị.
3. Nếu Python lỗi hoặc quá thời gian chờ, PHP vẫn giữ bình luận đã lưu ở trạng
   thái chờ kiểm duyệt, báo lỗi rõ ràng và cho thử lại hoặc xử lý thủ công.
   Thử lại dùng cùng mã yêu cầu/idempotency key để không tạo bản ghi trùng.
4. Người duyệt lọc hàng chờ theo bài, thời gian hoặc trạng thái; xem nội dung
   gốc, chọn **Cho đăng** hoặc **Ẩn bình luận**, nhập lý do. Trang bài đăng chỉ
   phản ánh quyết định sau khi lưu thành công.
5. Quyết định mới và mọi lần sửa được ghi lịch sử gồm trạng thái trước/sau,
   người xử lý, thời điểm và lý do. Người có quyền có thể tìm bình luận đã xử
   lý và khôi phục bình luận bị giữ nhầm.
6. API kiểm bình luận cho phép trang mẫu khác gửi bình luận và nhận lại trạng
   thái; không cung cấp nội dung ẩn/chờ cho người xem không có quyền.

```mermaid
sequenceDiagram
    actor Viewer as Người dùng
    participant PHP as Ứng dụng PHP
    participant DB as CSDL / kho tệp
    participant Py as Dịch vụ Python
    actor Mod as Người duyệt

    Viewer->>PHP: Gửi bình luận + post_id + mã yêu cầu
    PHP->>PHP: Từ chối nếu nội dung trống
    PHP->>DB: Lưu bình luận gắn bài (chống trùng mã yêu cầu)
    PHP->>Py: JSON phân loại spam
    alt Python phản hồi
        Py-->>PHP: Nhãn phân loại
        PHP->>DB: Lưu nhãn và trạng thái chờ/đã đăng
    else Python lỗi hoặc quá hạn
        PHP->>DB: Giữ trạng thái chờ kiểm duyệt
        PHP-->>Viewer: Báo lỗi, bình luận đã được lưu
        Mod->>PHP: Thử lại cùng mã hoặc xử lý thủ công
    end
    PHP-->>Viewer: Trả trạng thái hiện tại
    Mod->>PHP: Cho đăng / Ẩn + lý do
    PHP->>DB: Lưu quyết định và lịch sử trước/sau
    PHP-->>Viewer: Cập nhật sau khi lưu thành công
```

## 3. Phân công vai trò

| Thành viên / màu | Vai trò và phần trong sơ đồ | Trách nhiệm theo yêu cầu | Sản phẩm bàn giao |
|---|---|---|---|
| **Mạc Đức Thắng** · xanh dương | Luồng người dùng / giao diện web | Danh sách và trang bài đăng; form bình luận từ chối rỗng; hiển thị chờ/đã đăng; hàng chờ lọc theo bài, thời gian, trạng thái; xem nội dung gốc; nút “Cho đăng”, “Ẩn bình luận”; thông báo trạng thái mới và giữ bộ lọc; responsive, nhãn truy cập và bàn phím | Giao diện viewer/moderator, kiểm tra UI desktop/mobile và bàn phím, xử lý loading/lỗi/rỗng, an toàn hiển thị văn bản |
| **Nguyễn Việt Hoàng** · cam | Ứng dụng PHP và API dùng lại | Quản lý bài mẫu; xác thực bình luận và `post_id`; gọi Python qua JSON; lưu kết quả; thao tác duyệt/ẩn/khôi phục có lý do; phân quyền; lịch sử trước/sau, người xử lý và thời điểm; API cho trang mẫu khác; timeout, retry idempotent và phản hồi lỗi | Route/service PHP, API contract, kiểm tra quyền và dữ liệu, xử lý lỗi Python, idempotency, tài liệu API |
| **Nguyễn Trung Kiên** · xanh lá | CSDL/kho tệp và nhập dữ liệu | Mô hình hóa bài đăng, bình luận, nhãn, kết quả phân loại, trạng thái/quyết định, lịch sử và mã yêu cầu; nhập tập bình luận tiếng Việt được phép chia sẻ, gồm nội dung hợp lệ có liên kết; truy vấn số chờ/đã duyệt/ẩn và thống kê | ERD/schema SQL hoặc cấu trúc kho tệp đã thống nhất, migration/seed, tập dữ liệu có nhãn và nguồn, truy vấn thống kê, kiểm tra không trùng |
| **Cao Minh Hưng** · tím | Dịch vụ Python và tích hợp AI | Cấu hình/triển khai mô hình AI hoặc API AI; chuẩn hóa dữ liệu đầu vào; endpoint phân loại spam qua JSON; kiểm thử nội dung hợp lệ có liên kết và quảng cáo lặp; tạo tập đánh giá riêng; đo spam bỏ lọt và nội dung hợp lệ bị giữ nhầm; mô tả lỗi để PHP chuyển sang hàng chờ | Dịch vụ Python/AI, contract JSON, tập kiểm thử có nhãn, báo cáo số đo lỗi phân loại, hướng dẫn chạy và ghi rõ mô hình/nguồn dữ liệu sử dụng |

## 4. Ranh giới trách nhiệm

### Mạc Đức Thắng - Giao diện

- Trạng thái trong giao diện chỉ cập nhật thành công sau khi PHP xác nhận đã lưu.
- Sau thao tác duyệt, giữ bộ lọc bài/thời gian/trạng thái đang chọn.
- Render bình luận như văn bản thuần; không chèn nội dung người dùng thành HTML.
- Hiển thị thông báo bằng chữ cho đang xử lý, lỗi, chưa có kết quả và thành công.

### Nguyễn Việt Hoàng - PHP/API

- PHP là nguồn tin cậy cho trạng thái cuối; validate nội dung và liên kết bài ở server.
- Chỉ người có quyền mới được duyệt, ẩn, sửa quyết định hoặc xem lịch sử.
- Khi Python lỗi/quá hạn, không mất bình luận: đánh dấu chờ, báo trạng thái,
  cho retry hoặc xử lý thủ công; retry giữ mã yêu cầu để tránh bản ghi trùng.
- Mọi thay đổi quyết định ghi trạng thái trước/sau, người thao tác, thời điểm
  và lý do.

### Nguyễn Trung Kiên - CSDL/Dữ liệu

- Chọn SQL hoặc kho tệp theo thống nhất nhóm; bảo đảm lưu bền và có thể truy vết.
- Lưu riêng nhãn phân loại và quyết định của người duyệt, không ghi đè nhãn gốc.
- Dùng truy vấn tham số hóa nếu chọn SQL; ràng buộc duy nhất cho mã yêu cầu.
- Bảo đảm dữ liệu thống kê có nhãn chuẩn để tính spam bỏ lọt và hợp lệ bị giữ nhầm.

### Cao Minh Hưng - Python/AI/Phân loại

- Dịch vụ AI/Python chỉ phân loại; không tự ghi hoặc đổi quyết định duyệt trong CSDL.
- Lựa chọn mô hình AI theo thống nhất nhóm, có thể dùng mô hình mã nguồn mở
  hoặc dịch vụ AI có tài liệu và điều kiện sử dụng rõ ràng.
- Không gửi dữ liệu nhạy cảm hoặc bí mật cho dịch vụ AI bên ngoài; giới hạn
  payload gồm nội dung bình luận cần phân loại và mã yêu cầu không chứa thông tin riêng.
- Chuẩn hóa kết quả thành nhãn, điểm tin cậy và lý do ngắn khi mô hình hỗ trợ.
- Dùng nội dung tiếng Việt được phép chia sẻ; đánh giá riêng các liên kết hợp lệ.
- Hợp đồng lỗi/time-out phải được PHP xử lý thành trạng thái chờ kiểm duyệt.
- Báo cáo rõ cách tính spam bỏ lọt (false negative) và nội dung hợp lệ bị giữ nhầm
  (false positive) trên tập có nhãn.

## 5. Tiêu chí nghiệm thu theo yêu cầu

1. **Bài đăng và bình luận:** quản trị viên tạo được bài mẫu; người dùng gửi bình
   luận không rỗng và bình luận được lưu đúng bài; giao diện thể hiện đang chờ
   hoặc đã đăng.
2. **Phân loại:** PHP gọi Python bằng JSON, lưu kết quả; chỉ nội dung hợp lệ theo
   quy tắc đã công bố được đăng; mục nghi spam vào hàng chờ. Khi Python lỗi hoặc
   quá hạn, bình luận vẫn được lưu và chờ kiểm duyệt.
   **Cao Minh Hưng** chịu trách nhiệm mô hình AI, dịch vụ Python, contract JSON,
   cấu hình ngưỡng và báo cáo chất lượng phân loại.
3. **Hàng chờ:** lọc theo bài, thời gian, trạng thái; xem nội dung gốc; “Cho đăng”
   hoặc “Ẩn bình luận” cần lý do; bài đăng phản ánh trạng thái mới sau khi lưu.
4. **Sửa và lịch sử:** người có quyền tìm bình luận đã xử lý, khôi phục nếu giữ
   nhầm; xem người xử lý, thời điểm và lý do trước/sau mỗi lần sửa.
5. **Thống kê và tích hợp:** hiển thị số chờ/đã duyệt/ẩn, spam bỏ lọt và nội dung
   hợp lệ bị giữ nhầm trên tập có nhãn; trang khác dùng API gửi bình luận và nhận trạng thái.
6. **An toàn và trải nghiệm:** dữ liệu tiếng Việt được phép chia sẻ, có nội dung
   hợp lệ kèm liên kết; bình luận hiển thị dạng văn bản an toàn; giao diện responsive,
   bàn phím truy cập được, có trạng thái xử lý/lỗi/rỗng.
7. **Ca demo bắt buộc:** gửi “Tài liệu buổi 2 ở link này” và một quảng cáo lặp;
   nếu bình luận hợp lệ bị giữ thì người duyệt cho đăng được và lịch sử ghi quyết
   định mới; báo cáo số spam bỏ lọt và số bình luận hợp lệ bị giữ.
8. **Retry:** cố ý làm Python lỗi/quá hạn, xác nhận bình luận gốc còn lưu, có thể
   thử lại hoặc xử lý thủ công, retry không sinh bình luận trùng.

## 6. Kiểm soát tích hợp

- Thống nhất trước API JSON, trạng thái, quy tắc nhãn và công nghệ lưu trữ.
- Frontend chỉ gọi PHP API; không truy cập Python hoặc CSDL trực tiếp.
- PHP gọi Python qua contract JSON có timeout rõ ràng; PHP kiểm tra và lưu kết quả.
- Thay đổi schema, API hoặc nhãn phải được cả nhóm review; mỗi miền có test tích hợp.
- Demo hiện tại trong `demo/` vẫn là Node.js/JSON/SSE; PHP, Python và CSDL nêu
  trong phần này là kiến trúc mục tiêu, chưa phải chức năng đã triển khai.
