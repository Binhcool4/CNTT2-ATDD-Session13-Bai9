import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Booking API characterization tests', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('GET /api/rooms returns rooms without bookedSlots when no date is passed, and hides cancelled slots when filtered by date', async () => {
    const allRooms = await server.api('/api/rooms');
    assert.equal(allRooms.status, 200);
    assert.ok(Array.isArray(allRooms.body));
    assert.equal(allRooms.body.length, 3);
    for (const room of allRooms.body) {
      assert.equal('bookedSlots' in room, false);
    }

    const targetDate = '2032-04-10';
    const created = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lịch sẽ hủy kiểm tra rooms',
        date: targetDate,
        startTime: '08:00',
        endTime: '09:00',
      }),
    });
    assert.equal(created.status, 201);

    const list = (await server.api('/api/bookings?owner=Nam')).body;
    const booking = list.find((b) => b.date === targetDate && b.title === 'Lịch sẽ hủy kiểm tra rooms');
    await server.api(`/api/bookings/${booking.id}/cancel`, {method: 'PATCH', body: JSON.stringify({scope: 'single'})});

    const filtered = await server.api(`/api/rooms?date=${targetDate}`);
    assert.equal(filtered.status, 200);
    const room1 = filtered.body.find((r) => r.id === 1);
    assert.deepEqual(room1.bookedSlots, []);
  });

  it('POST /api/bookings rejects recurring weeks > 12 or non-integer with 400, and returns 409 when all weeks conflict', async () => {
    const tooManyWeeks = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lặp quá số tuần',
        date: '2032-05-01',
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 13,
      }),
    });
    assert.equal(tooManyWeeks.status, 400);
    assert.equal(tooManyWeeks.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');

    const floatWeeks = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lặp số thực',
        date: '2032-05-01',
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 2.5,
      }),
    });
    assert.equal(floatWeeks.status, 400);

    // Block both weeks 2032-05-01 and 2032-05-08
    for (const date of ['2032-05-01', '2032-05-08']) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 2,
          owner: 'Hà',
          title: 'Lịch chặn toàn bộ',
          date,
          startTime: '10:00',
          endTime: '11:00',
        }),
      });
      assert.equal(res.status, 201);
    }

    const allConflict = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Chuỗi bị trùng hết',
        date: '2032-05-01',
        startTime: '10:00',
        endTime: '11:00',
        repeatWeekly: true,
        weeks: 2,
        skipConflicts: true,
      }),
    });
    assert.equal(allConflict.status, 409);
    assert.equal(allConflict.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
  });

  it('POST /api/bookings/:id/cancel with empty body cancels a single booking, and cancelling an already-cancelled future booking returns 200 with empty cancelledIds', async () => {
    const targetDate = localIsoDate(10);
    const created = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Hủy bằng POST body rỗng',
        date: targetDate,
        startTime: '16:00',
        endTime: '17:00',
      }),
    });
    assert.equal(created.status, 201);

    const list = (await server.api('/api/bookings?owner=Nam')).body;
    const booking = list.find((b) => b.date === targetDate && b.title === 'Hủy bằng POST body rỗng');
    assert.ok(booking);

    const firstCancel = await server.api(`/api/bookings/${booking.id}/cancel`, {method: 'POST'});
    assert.equal(firstCancel.status, 200);
    assert.equal(firstCancel.body.status, 'cancelled');
    assert.deepEqual(firstCancel.body.cancelledIds, [booking.id]);

    // Current behavior: re-cancelling an already-cancelled future booking returns 200 with cancelledIds: []
    const secondCancel = await server.api(`/api/bookings/${booking.id}/cancel`, {method: 'PATCH'});
    assert.equal(secondCancel.status, 200);
    assert.equal(secondCancel.body.status, 'cancelled');
    assert.deepEqual(secondCancel.body.cancelledIds, []);
  });

  it('PATCH /api/bookings/:id/cancel with scope following returns 409 when all remaining occurrences have already started', async () => {
    const startDate = localIsoDate(-14);
    const seriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Chuỗi hoàn toàn trong quá khứ',
        date: startDate,
        startTime: '08:00',
        endTime: '09:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(seriesRes.status, 201);

    const occurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(occurrences.length, 2);

    const cancelRes = await server.api(`/api/bookings/${occurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelRes.status, 409);
    assert.equal(cancelRes.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');
  });

  it('PATCH /api/bookings/:id/reschedule returns 400 on broken JSON, and unknown /api route returns 404', async () => {
    const brokenRes = await server.api('/api/bookings/1/reschedule', {
      method: 'PATCH',
      body: '{invalid-json',
    });
    assert.equal(brokenRes.status, 400);
    assert.equal(brokenRes.body.error, 'Dữ liệu không hợp lệ');

    const missingApi = await server.api('/api/does-not-exist');
    assert.equal(missingApi.status, 404);
    assert.equal(missingApi.body.error, 'Không tìm thấy');

    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
  });
});
