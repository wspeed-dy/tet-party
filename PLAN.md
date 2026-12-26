# Lộ trình Tết Party

Các mốc được chia để mỗi phần có thể kiểm thử trước khi mở rộng. Không hiển thị thao tác chơi nếu tính năng chưa được triển khai.

1. **Nền tảng:** scaffold client/server, cấu hình môi trường, CI, schema PostgreSQL và giao diện mobile.
2. **Phòng online:** tạo/tham gia phòng, mã mời, chat, quyền host, reconnect, cleanup và state server-authoritative.
3. **Cờ Tỷ Phú Sài Gòn:** engine thuần, luật và bot được kiểm thử; sau đó kết nối vào phòng online.
4. **Ma Sói Standard:** chia vai theo cấu hình, chu kỳ ngày/đêm, hành động bí mật và lọc dữ liệu theo người nhận.
5. **Tài khoản và Đồng:** session an toàn, wallet ledger giao dịch nguyên tử, quà tặng một lần và lịch sử.
6. **Bốn trò còn lại:** Tiến lên, Xì dách, Bầu cua và Lô tô; mỗi trò có engine, state machine và giao diện riêng.
7. **Admin và lì xì 2027:** phân quyền, audit log, quản trị cấu hình, claim idempotent theo múi giờ Việt Nam.
8. **Phát hành:** load/security tests, quan sát vận hành, backups, kiểm tra latency từ Việt Nam và triển khai nhiều instance.

## Quy tắc kỹ thuật

- Không đặt cược, không quy đổi Đồng thành tiền thật.
- Không để client quyết định kết quả hoặc số dư.
- Dữ liệu bí mật chỉ gửi đến người chơi có quyền nhận.
- Không tạo XP, level, nhiệm vụ, xếp hạng, kết bạn hoặc thành tích.
- Không coi chuyển tab là mất kết nối.
- Không tuyên bố hỗ trợ tải lớn trước khi có kết quả stress test.
