# RepoStory — đọc repository từ bản đồ đến dòng code

RepoStory giúp bạn kiểm tra một câu hỏi cụ thể như “Nút gửi nhiệt độ liên quan đến hàm nào?” hoặc “Sau khi đổi ngưỡng, hàm nào thực sự bị sửa?”. Bản đồ được tạo khi analyzer đọc source. Mỗi cạnh có thể mở một hoặc nhiều vị trí bằng chứng của đúng snapshot.

Giao diện mặc định dùng **Tiếng Việt**. Dùng bộ chọn ngôn ngữ trên thanh trên cùng để chuyển sang **English**. Trình duyệt ghi nhớ lựa chọn cho lần sau. Tên hàm, đường dẫn và đoạn mã bằng chứng giữ nguyên theo dự án.

## Chạy trên máy

Cài Node.js từ 22.15 trở lên. Mở terminal trong thư mục có `package.json`. Trong PowerShell trên Windows, chạy

```powershell
npm.cmd ci --offline
npm.cmd start
```

Mở **http://127.0.0.1:4317**. Trên macOS/Linux dùng `npm` thay cho `npm.cmd`. Hai gói phụ thuộc đã nằm trong thư mục `vendor/`. App không cần API key.

## Thử trong vài phút

1. Màn hình đầu mở **Theo dõi nhiệt độ**. Bấm vào cạnh nét đứt nối request với endpoint `POST /api/readings`. Trong **Chi tiết bằng chứng**, đổi **Vị trí** để xem lời gọi fetch, đăng ký route và prefix mount.
2. Chọn **Hướng dẫn từng bước → Gửi một số đo hợp lệ**, dùng **Bước tiếp** hoặc phím mũi tên. Node và đoạn code đổi theo bước. Thứ tự giải thích và số đo minh họa do tác giả cung cấp.
3. Chọn **Thay đổi** và so sánh **Bản gốc · 70 °C** với **Bản đã sửa · 75 °C**. Bạn sẽ thấy hai hàm đổi. Mở một hàm để xem trên bản đồ. Thử **Chỉ thêm chú thích** để thấy source có thay đổi nhưng graph giữ nguyên.
4. Chọn **Mở dự án**, tải `todo.zip`, rồi nhập lại qua **Phân tích mã nguồn từ ZIP**. Đây là project độc lập, có route `/tasks`. Sau lần đầu, thêm ZIP thứ hai vào cùng project ở mục **Dự án đích**.
5. Chọn node hoặc cạnh rồi bấm **Tạo hướng dẫn** hay **Thêm chú thích**. Với project local, các thay đổi được lưu trên máy. Với sample hoặc JSON nhập lại, dùng **Xuất báo cáo** để giữ các chỉnh sửa sau khi đóng tab.
6. **Xuất báo cáo** mặc định bỏ đoạn nguồn. Đánh dấu **Kèm đoạn trích mã nguồn** để xem trước nội dung trước khi tải. Một JSON bên ngoài luôn mang nhãn **Báo cáo đã nhập — chưa phân tích lại**.

## Đọc các nhãn

| Nhãn UI | Diễn giải |
| --- | --- |
| Từ mã nguồn | Parser xác định được cấu trúc hoặc quan hệ tại vị trí cụ thể |
| Suy luận | Ví dụ, method và path khớp nhưng chưa xác định service thực nhận request |
| Tác giả cung cấp | Tên thân thiện, note, nhóm và thứ tự walkthrough do người viết cung cấp |
| Dữ liệu minh họa | Dữ liệu ví dụ của bước giải thích |

Ứng dụng chưa thu trace. Quan hệ chưa resolve xuất hiện trong **Tổng quan → Tham chiếu chưa xác định**. Fixtures nhiệt độ dùng React, Express, HTTP và bộ nhớ trong. Todo API dùng cùng analyzer.

## Kiểm tra và bàn giao

- `npm test` chạy kiểm thử core và API. `npm run build` tạo demo tĩnh ở `dist/`. Sau build, `npm run test:e2e` kiểm tra cả local và static trong Chromium.
- Bản tĩnh chỉ mở sample hoặc JSON. Bản local thêm nhập ZIP, quản lý snapshot, hủy job và lưu/xóa project. Dữ liệu local mặc định ở `.repostory/`; vào **Mở dự án → Quản lý** để xóa.
- Phiên bản này dùng Node HTTP, TypeScript Compiler API và giao diện ES modules/SVG để cài và chạy offline. Tài liệu kiến trúc ghi khác biệt với stack ban đầu.
- Trước khi public, chọn tên phát hành, chạy CI trên host đích và xem lại notices. Repository có checklist, CI, ảnh thật và hướng dẫn đóng góp.

[Ma trận hỗ trợ](docs/SUPPORT.md) · [Kiến trúc và hợp đồng evidence](docs/ARCHITECTURE.md) · [Kiểm chứng và giới hạn](docs/VERIFICATION.md) · [Đóng góp](CONTRIBUTING.md)
