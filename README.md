# LiveTube - hệ thống kiểm duyệt bình luận PHP/Python

Đồ án môn Phát triển phần mềm mã nguồn mở của nhóm về quản lý bài đăng và kiểm
duyệt bình luận. Kiến trúc mục tiêu dùng ứng dụng web PHP, dịch vụ Python để
phân loại spam và CSDL/kho tệp. Mã nguồn hiện chạy được trong repository vẫn là
demo Node.js; không nhầm demo này với ứng dụng PHP mục tiêu hoặc hệ thống production.

## Công nghệ và phần mềm cần thiết

Tất cả phần mềm dưới đây đều là mã nguồn mở. Để chạy demo hiện tại, chỉ cần
Node.js và một trình duyệt; Git cần nếu bạn muốn clone/quản lý mã nguồn. PHP và
Python dùng cho kiến trúc mục tiêu, hiện chưa được tích hợp vào demo. Trình soạn
thảo là tùy chọn.

| Phần mềm | Bắt buộc? | Mục đích | Tải về / giấy phép |
|---|---|---|---|
| [Node.js](https://nodejs.org/) (bản LTS) | Có cho demo hiện tại | Chạy HTTP server của demo; bộ cài kèm npm | MIT |
| [PHP](https://www.php.net/) | Khi triển khai kiến trúc mục tiêu | Ứng dụng web, API bài đăng và kiểm duyệt | PHP License |
| [Python](https://www.python.org/) | Khi triển khai kiến trúc mục tiêu | Dịch vụ phân loại spam được PHP gọi qua JSON | PSF License |
| [Git](https://git-scm.com/downloads) | Khi làm việc với mã nguồn | Clone, tạo nhánh và theo dõi thay đổi | GPL-2.0-or-later |
| [Mozilla Firefox](https://www.mozilla.org/firefox/new/) | Cần một trình duyệt | Mở giao diện người xem và Studio | MPL-2.0 |
| [VSCodium](https://vscodium.com/) | Tùy chọn | Đọc và sửa mã nguồn bằng editor mã nguồn mở | MIT |

Không cần cài PHP, Python, cơ sở dữ liệu, framework frontend hay thư viện npm
để chạy bản demo hiện tại. `demo/package.json` chỉ khai báo lệnh `start`, không
khai báo dependencies. Công nghệ lưu trữ SQL/kho tệp của phiên bản mục tiêu cần
được nhóm thống nhất trước khi triển khai.

### Cài đặt trên Windows (demo hiện tại)

1. Cài [Git for Windows](https://git-scm.com/download/win) nếu cần làm việc với
   repository. Có thể để các tùy chọn mặc định trong bộ cài.
2. Tải và cài bản **LTS** từ [nodejs.org](https://nodejs.org/). npm được cài
   cùng Node.js; đóng rồi mở lại terminal sau khi cài đặt.
3. Cài Firefox để mở ứng dụng. VSCodium là tùy chọn nếu cần editor.
4. Mở PowerShell hoặc terminal và kiểm tra:

   ```powershell
   node --version
   npm --version
   git --version
   ```

   Nếu chưa cài Git thì có thể bỏ qua lệnh `git --version`.

## Chạy demo

Mở terminal tại thư mục `demo/` và chạy:

```powershell
cd demo
npm start
```

Sau đó mở:

- Trang người xem: <http://localhost:3000>
- Studio: <http://localhost:3000/studio.html>

Dùng `Ctrl+C` trong terminal để dừng server. Không cần chạy `npm install` cho
bản demo hiện tại. Hướng dẫn chi tiết, cấu hình server và lưu ý khi truy cập
từ thiết bị khác nằm trong [demo/README.MD](demo/README.MD).

## Chạy giao diện OpenLive

Giao diện React/Vite là frontend riêng, dùng dữ liệu mô phỏng và không sửa ứng
dụng tham chiếu trong `demo/`. Để chạy:

```powershell
cd frontend
npm install
npm run dev
```

Mở URL localhost mà Vite in ra. Chi tiết về luồng OTP mô phỏng, giới hạn xác
thực và lệnh build nằm trong [frontend/README.md](frontend/README.md).

Phần PHP + Python mục tiêu chưa có ứng dụng chạy được nên chưa có lệnh cài đặt
hoặc khởi chạy riêng. Sẽ bổ sung hướng dẫn khi mã nguồn và công nghệ lưu trữ
được thống nhất.

## Cấu trúc

```text
.
|-- .agents/skills/       Skills phát triển, kiểm thử, moderation, docs, Git, review, security
|-- demo/                 Ứng dụng livestream và Studio chạy bằng Node.js
|-- frontend/             Giao diện OpenLive React/Vite độc lập
|-- docs/
|   |-- FILTER-DESIGN.md       Thiết kế bộ lọc bình luận
|   |-- PHAN-CONG-CONG-VIEC.md Phân công nhóm bốn người
|   `-- SO-DO-KIEN-TRUC-VA-PHAN-CONG.md
                                Sơ đồ kiến trúc và phân công vai trò
`-- README.md             Hướng dẫn cài đặt và chạy dự án
```

Xem [phân công đề tài chính thức cho nhóm 4 người](docs/PHAN-CONG-CONG-VIEC.md),
dựa trên kiến trúc mục tiêu PHP + Python + CSDL/kho tệp, để biết module,
sản phẩm bàn giao, milestone và tiêu chí nghiệm thu. Demo hiện tại vẫn dùng
Node.js; kiến trúc mục tiêu chưa được triển khai trong demo.

Xem [sơ đồ kiến trúc hệ thống và phân công vai trò](docs/SO-DO-KIEN-TRUC-VA-PHAN-CONG.md)
để phân biệt kiến trúc demo đang chạy với kiến trúc mục tiêu.

Skills hướng dẫn cho nhóm nằm trong [.agents/skills/](.agents/skills/). Skill
`php-backend` dành cho phần PHP mục tiêu; `feature-development` dành cho demo
Node.js hiện tại.

## Lưu ý

Đây là demo học tập, chưa có đăng nhập/xác thực chủ kênh và HTTPS; không dùng
với dữ liệu nhạy cảm hoặc triển khai công khai. Tham khảo
[hướng dẫn của demo](demo/README.MD) để biết giới hạn chức năng hiện tại.
