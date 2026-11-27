// R-61 公农历纪念日、覆盖顺序和倒计时
import { dateAtDay, dateKey, dayNumber, daysBetween, parseDate } from './dates.js';

// 与香港天文台的公农历对照表核对，顺序为 2025 至 2045。
const fallback = ['08-29', '08-19', '08-08', '08-26', '08-16', '08-05', '08-24',
  '08-12', '08-01', '08-20', '08-10', '08-28', '08-17', '08-07', '08-26',
  '08-14', '08-03', '08-22', '08-11', '07-31', '08-19'];
let chinese;
try {
  const f = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'numeric', day: 'numeric' });
  if (f.resolvedOptions().calendar === 'chinese') chinese = f;
} catch { /* 没有农历数据时使用校对表。 */ }
const lunarCache = new Map();

export function qixi(year, formatter = chinese) {
  if (!Number.isInteger(year) || year < 100 || year > 9999) return null;
  if (formatter === chinese && formatter && lunarCache.has(year)) return parseDate(lunarCache.get(year));
  if (formatter) {
    try {
      for (let d = new Date(year, 6, 1); d.getMonth() < 9; d.setDate(d.getDate() + 1)) {
        const parts = new Map(formatter.formatToParts(d).map((p) => [p.type, p.value]));
        if (/^(?:0?7|\u4e03\u6708)$/u.test(parts.get('month')) && /^0?7$/.test(parts.get('day'))) {
          if (formatter === chinese) lunarCache.set(year, dateKey(d));
          return d;
        }
      }
    } catch { /* 仍允许使用离线备用表。 */ }
  }
  const key = fallback[year - 2025];
  return key ? parseDate(year + '-' + key) : null;
}

function annual(year, value) {
  if (typeof value !== 'string') return null;
  const key = value.slice(5);
  if (key === '02-29') return parseDate(year + '-02-29') ?? parseDate(year + '-02-28');
  return parseDate(year + '-' + key);
}

export function markOn(love, today) {
  const date = parseDate(today);
  if (!date) return null;
  const key = dateKey(date), year = date.getFullYear();
  const start = parseDate(love?.start);
  const years = start ? year - start.getFullYear() : 0;
  const days = dayNumber(start, date);
  const monthDay = key.slice(5);
  const checks = [
    ['anniversary', years > 0 && key === dateKey(annual(year, love.start)), true],
    ['herBirthday', key === dateKey(annual(year, love?.birthdays?.her)), true],
    ['hundred', days > 0 && days % 100 === 0, false],
    ['myBirthday', key === dateKey(annual(year, love?.birthdays?.me)), false],
    ['valentine', monthDay === '02-14', false],
    ['d520', monthDay === '05-20', false],
    ['qixi', date.getMonth() >= 6 && date.getMonth() <= 8 && key === dateKey(qixi(year)), false],
  ];
  const selected = checks.find(([, matches]) => matches);
  if (!selected) return null;
  return { type: selected[0], full: selected[2], date, key, years, days };
}

export function upcoming(love, day, count = 3) {
  const from = parseDate(day);
  if (!from || count <= 0) return [];
  const result = [];
  for (let i = 0; i <= 730 && result.length < count; i++) {
    const date = dateAtDay(from, i + 1);
    const found = markOn(love, date);
    if (found) result.push({ ...found, remaining: daysBetween(from, date) });
  }
  return result;
}

export function eventText(love, event) {
  if (!event) return {};
  const words = love?.special?.[event.type] ?? {};
  const tokens = { n: event.years, d: event.days, me: love?.names?.me, her: love?.names?.her };
  const fill = (value) => String(value ?? '').replace(/\{(\w+)\}/g, (_, name) => tokens[name] ?? '');
  return { name: fill(words.name), wish: fill(words.wish), photo: words.photo };
}
