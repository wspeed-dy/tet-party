# Trạng thái dự án

**Cập nhật:** 2026-12-26

## Đã có

- Repository riêng tư `tet-party` đã được tạo.
- Vite + React + TypeScript client, bố cục mobile-first và tùy chọn reduced motion.
- Fastify + Socket.IO server với kiểm tra health.
- Phòng chờ realtime: tạo/vào phòng bằng mã 6 ký tự, tối đa 16 người, chat 280 ký tự, giới hạn tốc độ chat, lưu 200 tin mới nhất trong RAM, chuyển host khi host rời, xóa phòng rỗng.
- Cờ Tỷ Phú Sài Gòn online 2–6 người: bàn 24 ô, xúc xắc do server tạo, mua đất, thu phí, sự kiện, xây nhà theo bộ và luật xây đồng đều, tạm giữ, phá sản, thắng khi còn người chơi cuối. Giao diện bàn riêng, responsive PC/mobile, chat trong ván.
- 15 unit tests cho engine/phòng; đã thử tạo phòng hai client, bắt đầu ván, xác thực lượt và đồng bộ lượt kế tiếp qua Socket.IO.
- Production client build và TypeScript check chạy được.
- README, kiến trúc đề xuất và lộ trình.

## Chưa có

- Đồ họa game chất lượng phát hành, asset minh họa, animation game và SFX.
- Tài khoản, PostgreSQL schema/migrations, wallet ledger và session.
- Lưu phòng/chat bền vững, mật khẩu phòng, reconnect 120 giây, Redis và nhiều instance.
- Bot Cờ Tỷ Phú, trao đổi/đấu giá tài sản và các game khác: Tiến lên, Xì dách, Bầu cua, Lô tô, Ma Sói.
- Admin, lì xì, CI, triển khai, stress test và số liệu latency.

Cờ Tỷ Phú hiện là gameplay đầu tiên có thể chơi online, nhưng chưa phải bản phát hành hoàn chỉnh. Phòng, game và chat chỉ nằm trong RAM; reconnect sau khi mất kết nối chưa được hỗ trợ. Không triển khai bản này như dịch vụ công khai production.

## Lựa chọn dữ liệu/realtime

Khuyến nghị dùng PostgreSQL được quản lý (Supabase là một lựa chọn) cho dữ liệu bền vững, cùng game server Node.js riêng và Redis khi cần mở rộng realtime. Chạy database và game server gần nhau, rồi chọn vùng theo phép đo thực tế từ người chơi tại Việt Nam.
