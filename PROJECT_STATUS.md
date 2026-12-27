# Trạng thái dự án

**Cập nhật:** 2026-12-26

## Đã có

- Repository riêng tư `tet-party` đã được tạo.
- Vite + React + TypeScript client, bố cục mobile-first và tùy chọn reduced motion.
- Fastify + Socket.IO server với kiểm tra health.
- Phòng chờ realtime: tạo/vào phòng bằng mã 6 ký tự, tối đa 20 người, chat 280 ký tự, giới hạn tốc độ chat, lưu 200 tin mới nhất trong RAM, chuyển host khi host rời, xóa phòng rỗng.
- Cờ Tỷ Phú Sài Gòn online 2–6 người: bàn 24 ô, xúc xắc do server tạo, mua đất, thu phí, sự kiện, xây nhà theo bộ và luật xây đồng đều, tạm giữ, phá sản, thắng khi còn người chơi cuối. Giao diện bàn riêng, responsive PC/mobile, chat trong ván.
- Ma Sói Standard online 5–16 người: phân vai theo số người, ngày/đêm và bỏ phiếu theo timer server, hành động Sói/Tiên tri/Bảo vệ/Phù thủy, chat phe Sói chỉ gửi cho Sói còn sống, lọc role và kết quả soi theo client. Có giao diện làng riêng responsive.
- Bầu Cua online 2–10 người: sáu vòng, dự đoán riêng từng người chơi, xúc xắc và điểm thưởng do server tạo, không mất điểm khi đoán sai, lịch sử và giao diện bàn riêng.
- Lô Tô online 2–20 người: bảng cá nhân 3×9 với 15 số, máy chủ gọi số theo nhịp, kiểm tra thắng đủ bảng phía server, giao diện dò số responsive và chat.
- Unit tests cho engine/phòng; đã thử Cờ Tỷ Phú với hai client, Ma Sói với năm kết nối và Bầu Cua với ba kết nối: xác thực hành động, riêng tư vai trò/kênh chat/dự đoán.
- Production client build và TypeScript check chạy được.
- README, kiến trúc đề xuất và lộ trình.

## Chưa có

- Đồ họa game chất lượng phát hành, asset minh họa, animation game và SFX.
- Tài khoản, PostgreSQL schema/migrations, wallet ledger và session.
- Lưu phòng/chat bền vững, mật khẩu phòng, reconnect 120 giây, Redis và nhiều instance.
- Thợ săn và test cân bằng Ma Sói; bot/trao đổi tài sản Cờ Tỷ Phú; Tiến lên, Xì dách.
- Admin, lì xì, CI, triển khai, stress test và số liệu latency.

Cờ Tỷ Phú và Ma Sói hiện có gameplay online nhưng chưa phải bản phát hành hoàn chỉnh. Phòng, game và chat chỉ nằm trong RAM; reconnect sau khi mất kết nối chưa được hỗ trợ. Không triển khai bản này như dịch vụ công khai production.

## Lựa chọn dữ liệu/realtime

Khuyến nghị dùng PostgreSQL được quản lý (Supabase là một lựa chọn) cho dữ liệu bền vững, cùng game server Node.js riêng và Redis khi cần mở rộng realtime. Chạy database và game server gần nhau, rồi chọn vùng theo phép đo thực tế từ người chơi tại Việt Nam.
