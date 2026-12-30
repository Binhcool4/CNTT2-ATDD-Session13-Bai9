# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | tôi có đề bài này, bạn xem và hoàn thiện giúp tôi — [Nâng cao] Tách phần lịch ra file riêng (liệt kê đường API và trường hợp chưa có test; chọn ít nhất ba, viết test cho hành vi hiện tại, commit; tách các đường về lịch sang `server/bookings.js`; so số test trước và sau, đọc danh sách file đổi; mở web: đặt, hủy một lịch, hủy một chuỗi lặp). | - Khởi tạo git commit mốc ban đầu `8002ba4` (`chore: starting point`), chạy `npm install` và `npm test` (27/27 pass).<br>- Liệt kê bảng đường API và các trường hợp chưa có test trong `answers.md`.<br>- Viết 5 test giữ hành vi trong `tests/bookings.characterization.test.js` và commit **trước** khi refactor (`f3b6490`, 32/32 pass).<br>- Tách 4 nhóm đường về lịch (`GET /api/bookings`, `POST /api/bookings`, `PATCH/POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`) sang `server/bookings.js`, commit `2c5af1b`.<br>- Chạy lại `npm test` (32/32 pass), lưu bằng chứng vào `evidence/test-before-refactor.txt`, `evidence/test-after-refactor.txt`, `evidence/refactor-diff-stat.txt`, `evidence/api-smoke-check.txt`. | - Đọc `git log --oneline` và `git diff --stat f3b6490 2c5af1b`: xác nhận chỉ đổi `server/bookings.js` và `server/index.js`, không sửa file test nào trong commit refactor.<br>- So sánh số test trước (`32/32 pass`) và sau (`32/32 pass`).<br>- Kiểm tra `npm run build` thành công và API smoke test 3 luồng trên `http://localhost:5191` (lưu tại `evidence/api-smoke-check.txt`). |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Agent chưa tự mở trình duyệt Chrome để bấm và chụp ảnh kiểm tra giao diện trực quan 3 luồng (đặt, hủy một lịch, hủy một chuỗi lặp) trên `http://localhost:5190`.
- Phát hiện bằng cách nào: Trình duyệt tự động báo lỗi kết nối DevTools (`DevToolsActivePort` không tồn tại vì Chrome chưa bật remote debugging tại `chrome://inspect/#remote-debugging`).
- Đã xử lý và kiểm lại ra sao: Đã chạy kiểm tra trực tiếp 3 luồng (đặt lịch đơn, hủy lịch đơn, đặt chuỗi lặp 3 tuần và hủy chuỗi lặp) qua API thật tại `http://localhost:5191` và lưu kết quả vào `evidence/api-smoke-check.txt`. Người dùng có thể mở `http://localhost:5190` trên trình duyệt (hai server đang chạy sẵn) để kiểm tra giao diện bằng mắt và thêm ảnh chụp nếu cần.
