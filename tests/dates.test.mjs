// R-61、R-63、R-103 日期测试
import assert from 'node:assert/strict';
import test from 'node:test';
import { dateAtDay, dayNumber, formatDate, parseDate, splitCalendar } from '../js/lib/dates.js';

test('day one and leap day use civil calendar arithmetic', () => {
  assert.equal(dayNumber('2024-02-28', '2024-02-28'), 1);
  assert.equal(dayNumber('2024-02-28', '2024-03-01'), 3);
  assert.equal(formatDate(dateAtDay('2024-02-28', 2)), '2024.02.29');
});
test('invalid dates and missing data are handled safely', () => {
  assert.equal(parseDate('2023-02-29'), null);
  assert.equal(parseDate('2024-05'), null);
  assert.equal(dayNumber('', '2024-04-01'), null);
  assert.equal(dateAtDay('2024-02-28', 0), null);
  assert.equal(formatDate(null), '');
});
test('calendar split clamps an anchor to the end of a shorter month', () => {
  assert.deepEqual(splitCalendar('2023-01-31', '2023-03-01'), [0, 1, 1]);
  assert.deepEqual(splitCalendar('2020-02-29', '2021-02-28'), [1, 0, 0]);
  assert.deepEqual(splitCalendar('2023-05-20', '2026-11-24'), [3, 6, 4]);
});
