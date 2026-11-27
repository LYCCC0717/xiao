// R-61、R-64、R-103 日期优先级、公历农历和每日小事
import assert from 'node:assert/strict';
import test from 'node:test';
import { dateAtDay, dateKey } from '../js/lib/dates.js';
import { markOn, qixi, upcoming } from '../js/lib/moments.js';
import { dailyIndex, onThisDay } from '../js/lib/daily.js';

test('Qixi agrees with the observatory calendar, including the fallback', () => {
  for (const expected of ['2025-08-29', '2026-08-19', '2027-08-08', '2028-08-26', '2029-08-16']) {
    const year = Number(expected.slice(0, 4));
    assert.equal(dateKey(qixi(year)), expected);
    assert.equal(dateKey(qixi(year, null)), expected);
  }
  assert.equal(qixi(2046, null), null);
});

test('relevant anniversaries override birthdays and May 20 when dates coincide', () => {
  const love = { start: '2023-05-20', birthdays: { her: '0000-05-20', me: '0000-05-20' } };
  const event = markOn(love, '2026-05-20');
  assert.equal(event.type, 'anniversary');
  assert.equal(event.years, 3);
  assert.equal(event.full, true);
  assert.equal(markOn(love, dateAtDay(love.start, 1300)).type, 'hundred');
  assert.equal(markOn(love, '2026-08-19').type, 'qixi');
  assert.equal(upcoming(love, '2026-05-20', 3)[0].remaining, 0);
  assert.equal(markOn({ start: '2020-02-29' }, '2021-02-28').type, 'anniversary');
});

test('daily selection is deterministic and never repeats the preceding day with multiple items', () => {
  for (let count = 0; count < 10; count++) {
    let prior;
    for (let d = 1; d <= 400; d++) {
      const date = dateAtDay('2025-01-01', d);
      const result = dailyIndex(date, count);
      assert.equal(result, dailyIndex(date, count));
      if (count === 0) assert.equal(result, -1);
      else assert.ok(result >= 0 && result < count);
      if (count > 1 && d > 1) assert.notEqual(result, prior);
      prior = result;
    }
  }
});

test('memory photos prefer featured, then oldest, and exclude the current year', () => {
  const images = [
    { id: 'a', taken: '2020-05-18', best: false },
    { id: 'b', taken: '2024-05-18', best: true },
    { id: 'c', taken: '2023-05-18', best: true },
    { id: 'd', taken: '2026-05-18', best: true },
    { id: 'e', taken: '2022-05-19', best: true },
  ];
  assert.deepEqual(onThisDay(images, '2026-05-18'), { photo: images[2], years: 3 });
});
