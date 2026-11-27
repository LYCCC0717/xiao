// R-61、R-63、R-103 本地民用日期计算
const dayMs = 86_400_000;
const pad = (n) => String(n).padStart(2, '0');

export function parseDate(value) {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? new Date(value.getFullYear(), value.getMonth(), value.getDate()) : null;
  }
  const parts = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts) return null;
  const [, y, m, d] = parts.map(Number);
  if (y < 100) return null;
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

const ordinal = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / dayMs;

export function daysBetween(from, to) {
  const a = parseDate(from), b = parseDate(to);
  return a && b ? ordinal(b) - ordinal(a) : null;
}

export function dayNumber(start, today = new Date()) {
  const difference = daysBetween(start, today);
  return difference === null || difference < 0 ? null : difference + 1;
}

export function dateAtDay(start, day) {
  const date = parseDate(start);
  if (!date || !Number.isSafeInteger(day) || day < 1) return null;
  date.setDate(date.getDate() + day - 1);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function dateKey(value) {
  const d = parseDate(value);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '';
}

export function formatDate(value) {
  return dateKey(value).replaceAll('-', '.');
}

function offsetMonths(d, months) {
  const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(d.getDate(), last));
  return first;
}

export function splitCalendar(start, today = new Date()) {
  const a = parseDate(start), b = parseDate(today);
  if (!a || !b || a > b) return null;
  let months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (offsetMonths(a, months) > b) months--;
  return [Math.floor(months / 12), months % 12, daysBetween(offsetMonths(a, months), b)];
}
