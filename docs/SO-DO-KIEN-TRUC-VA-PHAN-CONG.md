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
| Xanh dương | **Mạc Đức Thắng** | Giao diện người xem và Studio |
| Cam | **Nguyễn Việt Hoàng** | Backend, xác thực, API và đồng bộ |
| Xanh lá | **Nguyễn Trung Kiên** | SQLite và dữ liệu |
| Tím | **Cao Minh Hưng** | Rule, ML/AI và quyết định kiểm duyệt |

```mermaid
flowchart TB
    subgraph Presentation["Tầng trình bày"]
        Web["Trang người xem<br/>HTML / CSS / JavaScript"]
        Studio["Studio moderator / admin"]
    end

    subgraph Application["Tầng ứng dụng"]
        Auth["Xác thực & phân quyền"]
        CommentAPI["API bình luận"]
        ModerationAPI["API kiểm duyệt"]
        StreamAPI["API livestream"]
        Sync["REST + SSE/WebSocket"]
    end

    subgraph Domain["Tầng nghiệp vụ"]
        RuleEngine["Rule Engine"]
        ModelEngine["ML/AI Inference"]
        Decision["Hợp nhất kết quả"]
        ActionLog["Lịch sử thao tác"]
    end

    subgraph Data["Tầng dữ liệu"]
        SQLite[("SQLite")]
        Users["users"]
        Comments["comments"]
        Results["moderation_results"]
        Actions["moderation_actions"]
        Streams["streams"]
        Models["model_runs"]
        SQLite --- Users
        SQLite --- Comments
        SQLite --- Results
        SQLite --- Actions
        SQLite --- Streams
        SQLite --- Models
    end

    Web --> Auth
    Studio --> Auth
    Web --> CommentAPI
    Studio --> ModerationAPI
    Studio --> StreamAPI

    Auth --> SQLite
    CommentAPI --> Comments
    CommentAPI --> RuleEngine
    CommentAPI --> ModelEngine
    RuleEngine --> Decision
    ModelEngine --> Decision
    Decision --> Comments
    Decision --> Results
    ModerationAPI --> Decision
    ModerationAPI --> ActionLog
    ActionLog --> Actions
    Decision --> Sync
    Sync --> Web
    Sync --> Studio

    classDef thang fill:#DBEAFE,stroke:#2563EB,color:#1E3A5F,stroke-width:2px
    classDef hoang fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:2px
    classDef kien fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:2px
    classDef hung fill:#F3E8FF,stroke:#9333EA,color:#581C87,stroke-width:2px

    class Web,Studio thang
    class Auth,CommentAPI,ModerationAPI,StreamAPI,Sync,ActionLog hoang
    class SQLite,Users,Comments,Results,Actions,Streams,Models kien
    class RuleEngine,ModelEngine,Decision hung
```

Luồng kiểm duyệt mục tiêu:

```mermaid
sequenceDiagram
    actor Viewer as Người xem
    participant API as Backend API
    participant DB as SQLite
    participant AI as Rule + ML/AI
    actor Moderator as Moderator/Admin
    participant Sync as SSE/WebSocket

    Viewer->>API: Gửi bình luận
    API->>API: Xác thực phiên và validate
    API->>DB: Lưu comment pending
    API->>AI: Chạy rule và mô hình
    AI-->>API: Trạng thái gợi ý + confidence + reason
    API->>DB: Lưu moderation_result
    API-->>Sync: Cập nhật hàng đợi/nội dung
    Sync-->>Moderator: Hiển thị held khi cần duyệt
    Moderator->>API: Duyệt/xoá/khôi phục/chặn
    API->>DB: Ghi action log trước/sau
    API->>DB: Cập nhật trạng thái cuối
    API-->>Sync: Broadcast trạng thái
    Sync-->>Viewer: Chỉ gửi/comment visible
```

Server là nguồn tin cậy cuối cho trạng thái bình luận. Frontend không tự tuyên bố
một tin đã được duyệt trước khi nhận xác nhận từ backend.

## 3. Phân công vai trò

| Vai trò | Thành viên | Phạm vi phụ trách chính | Sản phẩm bàn giao |
|---|---|---|---|
| Người xem và giao diện | **Mạc Đức Thắng** | Đăng ký/đăng nhập giao diện; trang livestream; gửi bình luận; hiển thị `visible`; responsive và accessibility | Component/trang viewer, Studio cơ bản, xử lý loading/lỗi/rỗng, luồng người dùng |
| Backend và phân quyền | **Nguyễn Việt Hoàng** | Account/session; role viewer/moderator/admin; middleware; API comment/moderation; thao tác duyệt | Route/controller/service, authorization, API contract, tài liệu bảo mật |
| Cơ sở dữ liệu và dữ liệu | **Nguyễn Trung Kiên** | ERD; migration SQLite; seed/backup; repository truy vấn; thống kê | Schema/migration, ERD, dữ liệu mẫu, query dashboard/action log |
| ML/AI, chất lượng và đặc tả | **Cao Minh Hưng** | Dataset; tiền xử lý; rule; mô hình; inference; ngưỡng; metric và tài liệu giới hạn | Dataset/quy trình tiền xử lý, model artifact, script train/inference, precision/recall/F1 |

## 4. Ranh giới trách nhiệm

### Mạc Đức Thắng - Viewer UI

- Hiển thị dữ liệu do server xác nhận.
- Gọi API và xử lý session phía giao diện.
- Không lưu quyền moderator và không tự thay đổi trạng thái kiểm duyệt.
- Phối hợp backend để thống nhất request/response và trạng thái lỗi.

### Nguyễn Việt Hoàng - Backend/API

- Là chủ sở hữu API contract và luồng xác thực.
- Thực thi authorization ở server, không tin tưởng quyền ở giao diện.
- Xác thực request và giới hạn dữ liệu đầu vào.
- Ghi action log trước/sau khi moderator thay đổi trạng thái.

### Nguyễn Trung Kiên - Database/Data

- Thiết kế schema và migration có thể tạo lại.
- Dùng truy vấn tham số hóa, foreign key và index phù hợp.
- Quản lý seed, reset demo, backup và chính sách lưu trữ.
- Cung cấp truy vấn cho dashboard và thống kê kiểm duyệt.

### Cao Minh Hưng - Moderation/ML

- Tách rule, cấu hình và model artifact khỏi database.
- Chuẩn hoá tiếng Việt, link, spam và nội dung bị chặn.
- Lưu model version, confidence và reason cho mỗi kết quả.
- Báo cáo metric trên tập test riêng; kết quả con người có quyền ghi đè.

## 5. Kiểm soát tích hợp

- Thay đổi API hoặc schema phải thông báo cả nhóm và cần ít nhất một reviewer.
- Frontend/UI chỉ phụ thuộc contract, không truy cập trực tiếp SQLite.
- Backend kiểm tra role và trạng thái; không dựa vào tên người dùng do client gửi.
- Rule/ML chỉ tạo gợi ý hoặc trạng thái tự động theo chính sách; moderator/admin
  kiểm soát hành động cuối và giữ nhật ký.
- Mỗi vai trò có ít nhất một test trong miền phụ trách.
