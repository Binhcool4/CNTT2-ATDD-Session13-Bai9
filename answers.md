# answers.md — Bài tập 09: [Nâng cao] Tách phần lịch ra file riêng

## 1. Liệt kê đường API và trường hợp chưa có test (trước khi refactor)

| Đường API | Đã có test trong bộ gốc | Trường hợp chưa có test |
|---|---|---|
| `GET /api/health` | Gọi gián tiếp trong `waitForHealth` và `safety.api.test.js` | Không có test riêng kiểm tra JSON `{ ok: true }` (đã được assert status 200). |
| `GET /api/rooms` | `GET /api/rooms?date=2030-12-20` kiểm tra phòng 1 có `bookedSlots` | - Gọi không có `?date` (phải trả danh sách phòng **không có** trường `bookedSlots`).<br>- Lịch `cancelled` không xuất hiện trong `bookedSlots` và phòng trống trả `bookedSlots: []`.<br>- Thứ tự `bookedSlots` tăng dần theo `start_time`. |
| `GET /api/bookings` | Gọi có `?owner=Nam` và không có `?owner` (để tìm lịch vừa tạo) | - Kiểm tra trực tiếp trả về lịch của nhiều `owner` và sắp xếp `date ASC, start_time ASC, id ASC`.<br>- Gọi với `owner` không có lịch nào (`[]`). |
| `POST /api/bookings` | Đặt đơn, trùng giờ, nối tiếp, khác phòng, payload lỗi (`400`), JSON hỏng, `title` chỉ khoảng trắng, ngày không tồn tại, phòng không tồn tại, lặp tuần với `weeks = 1`, trùng một phần (`partialConflict`), `skipConflicts: true` | - Lặp tuần với `weeks > 12` (ví dụ `13`) hoặc số thực (`2.5`).<br>- **Tất cả các tuần đều bị trùng** kể cả khi `skipConflicts: true` (`409`).<br>- `owner` rỗng hoặc chỉ khoảng trắng (`400`). |
| `PATCH` / `POST /api/bookings/:id/cancel` | Hủy `PATCH` với `scope: 'single'` và `scope: 'following'`, 404, JSON hỏng, lịch tương lai/quá khứ/đang diễn ra, chuỗi qua hiện tại | - Gọi bằng method `POST` với **body rỗng** (mặc định `scope = 'single'`).<br>- Hủy lại một lịch tương lai **đã ở trạng thái `cancelled`**.<br>- Hủy `scope: 'following'` khi **toàn bộ** lịch từ mốc đó trở đi đã bắt đầu/đã qua (`409`).<br>- Hủy `scope: 'following'` trên lịch đơn không có `seriesId`. |
| `PATCH /api/bookings/:id/reschedule` | 404, khung giờ sai (`400`), lịch đã hủy (`409`), lịch quá khứ/đang diễn ra (`409`), đổi giờ trống (`200`), đổi giờ trùng (`409`) | - **JSON hỏng** (`400`, server không sập).<br>- Đổi giờ vào đúng khung giờ đã được giải phóng bởi một lịch `cancelled` (`200`). |
| Đường `/api/*` không tồn tại | Chưa có | - Trả `404` `{ error: 'Không tìm thấy' }`. |

## 2. Các trường hợp đã chọn để viết test giữ hành vi (trước khi refactor)

Đã chọn **5** test mới, đặt riêng trong [tests/bookings.characterization.test.js](tests/bookings.characterization.test.js) và commit **trước** khi refactor (commit `f3b6490`):

1. `GET /api/rooms` không có `?date` trả danh sách 3 phòng không có `bookedSlots`; khi lọc `?date=...` thì lịch đã hủy không hiện trong `bookedSlots` (`[]`).
2. `POST /api/bookings` lặp tuần với `weeks = 13` hoặc `weeks = 2.5` trả `400`; khi tất cả các tuần đều bị trùng (kể cả có `skipConflicts: true`) trả `409` với `'Tất cả các tuần được chọn đều đã có lịch đặt'`.
3. `POST /api/bookings/:id/cancel` (method `POST`, body rỗng) hủy thành công lịch đơn; hủy lại lịch tương lai đã `cancelled` vẫn trả `200` với `cancelledIds: []` (ghi nhận hành vi hiện tại).
4. `PATCH /api/bookings/:id/cancel` với `scope: 'following'` khi toàn bộ lịch còn lại đã bắt đầu/đã qua trả `409` `'Không thể hủy lịch đã bắt đầu hoặc đã qua'`.
5. `PATCH /api/bookings/:id/reschedule` với JSON hỏng trả `400` và server vẫn sống; đường `/api/does-not-exist` trả `404` `'Không tìm thấy'`.

## 3. Hành vi lạ ghi nhận (KHÔNG sửa trong commit refactor)

| # | Vị trí | Hành vi quan sát | Xử lý |
|---|---|---|---|
| 1 | `PATCH`/`POST /api/bookings/:id/cancel` | Hủy lại một lịch tương lai đã ở trạng thái `cancelled` vẫn trả `200 { ok: true, id, status: 'cancelled', cancelledIds: [] }` thay vì `409`. | Chỉ ghi nhận và khóa hành vi bằng test trong `tests/bookings.characterization.test.js`, không sửa trong commit refactor. |
| 2 | `POST /api/bookings` | Khi kiểm tra phòng tồn tại dùng `Number(roomId) || 0`, nhưng lúc `INSERT` lại truyền raw `roomId` (không ép kiểu). | Không sửa trong commit refactor. |
| 3 | `POST /api/bookings` | `owner` và `title` được kiểm tra `.trim() !== ''` nhưng khi `INSERT` không `.trim()`, lưu nguyên khoảng trắng thừa nếu có. | Không sửa trong commit refactor. |
| 4 | `POST /api/bookings` | API cho phép tạo lịch mới ở ngày quá khứ (được các test cũ dùng để dựng dữ liệu quá khứ). | Không sửa trong commit refactor. |

## 4. So sánh số test trước và sau refactor

| Mốc | Commit | Số suites | Tổng test | Pass | Fail | Tệp bằng chứng |
|---|---|---|---|---|---|---|
| Gốc (`starter-booking-app`) | `8002ba4` | 3 | 27 | 27 | 0 | (chạy kiểm tra ban đầu) |
| Sau khi thêm test giữ hành vi | `f3b6490` | 4 | 32 | 32 | 0 | [evidence/test-before-refactor.txt](evidence/test-before-refactor.txt) |
| Sau khi refactor tách `server/bookings.js` | `2c5af1b` | 4 | 32 | 32 | 0 | [evidence/test-after-refactor.txt](evidence/test-after-refactor.txt) |

**Nhận xét:** Số test trước và sau refactor đều là **32/32 pass, 0 fail**. Không có file test nào bị sửa trong commit refactor.

## 5. Danh sách file đổi khi refactor

Lệnh: `git diff --stat f3b6490 2c5af1b` (lưu tại [evidence/refactor-diff-stat.txt](evidence/refactor-diff-stat.txt)):

```text
 server/bookings.js | 239 +++++++++++++++++++++++++++++++++++++++++++++++++++++
 server/index.js    | 206 +--------------------------------------------
 2 files changed, 242 insertions(+), 203 deletions(-)
```

- Lịch sử commit:
  - `8002ba4 chore: starting point`
  - `f3b6490 test: add characterization tests before refactoring bookings` (chỉ thêm `tests/bookings.characterization.test.js`)
  - `2c5af1b refactor: extract booking routes into server/bookings.js` (chỉ tách `server/bookings.js` và cập nhật `server/index.js`, **không sửa file test nào**)

## 6. Kết quả kiểm tra trên web (`http://localhost:5190`) và API (`http://localhost:5191`)

### Kiểm tra API trực tiếp trên server đang chạy (`http://localhost:5191`)

Lưu chi tiết tại [evidence/api-smoke-check.txt](evidence/api-smoke-check.txt):

| Luồng | Kết quả |
|---|---|
| `GET /api/health` | `200 {"ok":true}` |
| Đặt lịch đơn (`Kiem tra refactor don`, 20/04/2027, 09:00–10:00, Phòng Sen) | `201 {"ok":true}` (`id=4`, `status=booked`) |
| Hủy lịch đơn (`PATCH /api/bookings/4/cancel`, `scope: 'single'`) | `200`, `status: 'cancelled'`, `cancelledIds: [4]` |
| Đặt chuỗi lặp 3 tuần (`Kiem tra refactor chuoi`, 22/04/2027, 14:00–15:00, Phòng Trúc) | `201`, `createdCount: 3`, các ngày `2027-04-22`, `2027-04-29`, `2027-05-06` |
| Hủy chuỗi lặp từ buổi đầu (`PATCH /api/bookings/5/cancel`, `scope: 'following'`) | `200`, `cancelledIds: [5,6,7]`, cả 3 bản ghi đều chuyển `status: 'cancelled'` |

### Kiểm tra giao diện trên trình duyệt (`http://localhost:5190`)

- Trình duyệt tự động không kết nối được Chrome vì chưa bật remote debugging (`chrome://inspect/#remote-debugging`, thiếu `DevToolsActivePort`).
- Cả API server (`http://localhost:5191`) và Vite dev server (`http://localhost:5190`) đang chạy sẵn để người dùng mở trực tiếp kiểm tra giao diện và chụp ảnh bổ sung vào `evidence/` nếu cần.
- Lệnh `npm run build` đã thành công (build ra `dist/` không lỗi).
