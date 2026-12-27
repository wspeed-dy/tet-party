# Lộ trình Tết Party

Các mốc được chia để mỗi phần có thể kiểm thử trước khi mở rộng. Không hiển thị thao tác chơi nếu tính năng chưa được triển khai.

1. **Nền tảng:** Vite/React client, Fastify/Socket.IO server, giao diện responsive và kiểm thử nền đã có. Còn schema PostgreSQL, CI và triển khai.
2. **Phòng online:** tạo/tham gia phòng, mã mời, danh sách người chơi, chat giới hạn kích thước/tốc độ, chuyển host khi host rời và dọn phòng khi rỗng đã có trong RAM. Còn tài khoản, mật khẩu phòng, reconnect 120 giây, lưu bền vững, mời qua link và nhiều instance.
3. **Cờ Tỷ Phú Sài Gòn:** bản chơi online đầu tiên đã có 24 ô, lượt server-authoritative, xúc xắc, mua đất, trả phí, thẻ sự kiện, nâng cấp nhà đồng đều, tạm giữ, phá sản và kết thúc ván. Còn bot, giao dịch/đấu giá tài sản, lưu ván và thêm kiểm thử luật cân bằng.
4. **Ma Sói Standard:** đã có 5–16 người, role table theo số người, hành động đêm cho Sói/Tiên tri/Bảo vệ/Phù thủy, chat Sói riêng, chat ngày, thảo luận, bỏ phiếu, đồng hồ server và lọc thông tin theo từng client. Còn Thợ săn, kiểm thử cân bằng và xử lý reconnect.
5. **Tài khoản và Đồng:** session an toàn, wallet ledger giao dịch nguyên tử, quà tặng một lần và lịch sử; chưa triển khai.
6. **Bốn trò còn lại:** Bầu Cua đã có dự đoán 2–10 người, kết quả server, sáu lượt và điểm thưởng không cược. Còn Tiến lên, Xì dách và Lô tô; Ma Sói/room còn cần reconnect, lưu bền vững và kiểm thử cân bằng.
7. **Admin và lì xì 2027:** phân quyền, audit log, quản trị cấu hình và claim idempotent theo múi giờ Việt Nam; chưa triển khai.
8. **Phát hành:** load/security tests, quan sát vận hành, backups, kiểm tra latency từ Việt Nam và triển khai nhiều instance; chưa triển khai.

## Quy tắc kỹ thuật

- Không đặt cược, không quy đổi Đồng thành tiền thật.
- Không để client quyết định kết quả hoặc số dư.
- Dữ liệu bí mật chỉ gửi đến người chơi có quyền nhận.
- Không tạo XP, level, nhiệm vụ, xếp hạng, kết bạn hoặc thành tích.
- Không coi chuyển tab là mất kết nối.
- Không tuyên bố hỗ trợ tải lớn trước khi có kết quả stress test.
