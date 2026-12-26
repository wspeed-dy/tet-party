# Trạng thái dự án

**Cập nhật:** 2026-12-26

## Đã có

- Repository riêng tư `tet-party` đã được tạo.
- Vite + React + TypeScript client, bố cục mobile-first và tùy chọn reduced motion.
- Fastify + Socket.IO server với kiểm tra health.
- Phòng chờ realtime: tạo/vào phòng bằng mã 6 ký tự, tối đa 16 người, chat 280 ký tự, giới hạn tốc độ chat, lưu 200 tin mới nhất trong RAM, chuyển host khi host rời, xóa phòng rỗng.
- Bốn unit test engine phòng; production client build và TypeScript check chạy được.
- README, kiến trúc đề xuất và lộ trình.

## Chưa có

- Đồ họa game chất lượng phát hành, asset minh họa, animation game và SFX.
- Tài khoản, PostgreSQL schema/migrations, wallet ledger và session.
- Lưu phòng/chat bền vững, mật khẩu phòng, reconnect 120 giây, Redis và nhiều instance.
- Sáu game engines, bot, gameplay và giao diện riêng từng game.
- Admin, lì xì, CI, triển khai, stress test và số liệu latency.

Chưa có gameplay nào hoàn tất. Phòng và chat hiện là lát cắt đầu tiên để kiểm tra kết nối; dữ liệu nằm trong RAM và mất khi server dừng. Không triển khai bản này như dịch vụ công khai production.

## Lựa chọn dữ liệu/realtime

Khuyến nghị dùng PostgreSQL được quản lý (Supabase là một lựa chọn) cho dữ liệu bền vững, cùng game server Node.js riêng và Redis khi cần mở rộng realtime. Chạy database và game server gần nhau, rồi chọn vùng theo phép đo thực tế từ người chơi tại Việt Nam.
