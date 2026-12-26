# Tết Party

Nền tảng game party 2D tiếng Việt, ưu tiên chơi cùng bạn bè trên điện thoại và máy tính. Đồng trong game chỉ là điểm ảo: không nạp, rút, chuyển nhượng hay quy đổi thành tiền thật; không đặt cược.

## Chạy bản nền tảng hiện tại

Cần Node.js 20.19+ hoặc 22.12+.

```bash
npm install
npm run dev
```

Mở URL Vite hiển thị trong terminal. Hai thiết bị cùng mạng có thể vào bằng địa chỉ LAN của máy chạy dev. Server mặc định chạy ở cổng `3001`; Vite chuyển tiếp HTTP và Socket.IO tới server.

`npm run build`, `npm run typecheck` và `npm test` là các lệnh kiểm tra. Bản hiện tại có lobby tạo/tham gia phòng, chat realtime, Cờ Tỷ Phú Sài Gòn online 2–6 người và Ma Sói Standard 5–16 người. Ma Sói có các vai Dân, Sói, Tiên tri, Bảo vệ và Phù thủy; máy chủ điều khiển đêm, thảo luận, bỏ phiếu, đồng hồ và lọc vai/chat riêng tư theo người nhận.

Phòng, ván và 200 tin nhắn gần nhất lưu tạm trong RAM; dữ liệu mất khi server khởi động lại hoặc người chơi ngắt kết nối. Chưa có tài khoản, lưu ván bền vững, tự kết nối lại, giao dịch đất, bot hoặc Tiến lên, Xì dách, Bầu cua, Lô tô; chưa phải dịch vụ production.

## Kiến trúc đề xuất

- **Game client:** React + TypeScript + Vite; bố cục riêng cho từng trò, hỗ trợ mobile và reduced motion.
- **Game server:** Node.js + Fastify + Socket.IO. Máy chủ là nguồn sự thật duy nhất cho lượt chơi, kết quả, đồng ảo và quyền xem dữ liệu bí mật.
- **Dữ liệu lâu dài:** PostgreSQL (Supabase có thể vận hành phần PostgreSQL, backup và quản trị).
- **Realtime đa máy chủ:** Redis cho Socket.IO adapter, presence, timer có thể phục hồi và điều phối phòng.
- **Vị trí triển khai:** đặt game server và database cùng vùng gần người chơi, ưu tiên Singapore nếu đo từ Việt Nam cho kết quả tốt. Không thể cam kết “không delay”; cần đo RTT, tải đồng thời và reconnect trước khi công bố khả năng chịu tải.

Supabase Realtime phù hợp với cập nhật dữ liệu ứng dụng đơn giản, nhưng không nên dùng làm máy chủ quyết định luật game. Tác vụ game thời gian thực nên đi qua game server riêng; không đưa service-role key hoặc bí mật phòng lên client.

## Lộ trình

Xem [`PLAN.md`](PLAN.md) và [`PROJECT_STATUS.md`](PROJECT_STATUS.md). Chỉ đánh dấu tính năng hoàn tất sau khi có implementation và kiểm thử tương ứng.
