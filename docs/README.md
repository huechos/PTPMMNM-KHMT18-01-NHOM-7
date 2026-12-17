# Tài liệu dự án

Tài liệu được nhóm theo chủ đề để dễ tra cứu:

| Nhóm | Nội dung |
|---|---|
| [Kiến trúc](architecture/) | Sơ đồ hệ thống, ranh giới module và trách nhiệm |
| [Nhóm](team/) | Phân công thành viên và tiêu chí nghiệm thu |
| [Kiểm duyệt](moderation/) | Quy tắc phân loại, trạng thái và luồng duyệt |

Tài liệu chạy từng ứng dụng nằm cạnh mã nguồn:

- [Frontend React/Vite](../frontend/README.md)
- [Backend PHP/MySQL và API](../php/README.md)
- [Demo Node.js](../demo/README.MD)

PHP API có chế độ thử nghiệm file-backed, không cần MySQL, kèm dữ liệu ảo được
tạo tự động. Frontend có thể nối với chế độ đó; demo Node.js vẫn là ứng dụng
riêng. Dịch vụ Qwen tích hợp nằm trong `../ai-service/`; lần đầu bật Qwen từ
Studio, Vite tự cài dependencies và tải model vào cache máy. Classifier Python
mặc định cho spam vẫn theo contract riêng trong tài liệu PHP.
