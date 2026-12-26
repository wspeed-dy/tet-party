# Trạng thái dự án

**Cập nhật:** 2026-12-26

## Đã có

- Repository riêng tư `tet-party` đã được tạo.
- README, kiến trúc đề xuất và lộ trình ban đầu.

## Chưa có

- Mã nguồn client/server, giao diện chơi và tài sản hình ảnh.
- Tài khoản, PostgreSQL schema/migrations, wallet ledger và session.
- Phòng multiplayer, chat, reconnect, Redis và game engines.
- Admin, lì xì, kiểm thử, triển khai và số liệu hiệu năng.

Không có chức năng game nào được xem là hoàn tất ở thời điểm này. Tệp engine được nhắc đến trong yêu cầu ban đầu không có nội dung mã nguồn khả dụng trong phiên, vì vậy chưa thể khôi phục từ đó.

## Lựa chọn dữ liệu/realtime

Khuyến nghị dùng PostgreSQL được quản lý (Supabase là một lựa chọn) cho dữ liệu bền vững, cùng game server Node.js riêng và Redis khi cần mở rộng realtime. Chạy database và game server gần nhau, rồi chọn vùng theo phép đo thực tế từ người chơi tại Việt Nam.
