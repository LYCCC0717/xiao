// R-64 每日小事和往年同日
import { dateKey, daysBetween, parseDate } from './dates.js';

const epoch = '1900-01-01';
const cache = new Map();

function candidate(date, count) {
  let hash = 2166136261;
  for (const ch of dateKey(date)) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return (hash >>> 0) % count;
}

export function dailyIndex(value, count) {
  const date = parseDate(value);
  if (!date || !Number.isSafeInteger(count) || count < 1) return -1;
  if (count === 1) return 0;
  if (count === 2) return (candidate(parseDate(epoch), count) + Math.abs(daysBetween(epoch, date))) % count;
  const key = dateKey(date) + ':' + count;
  if (cache.has(key)) return cache.get(key);
  let prev;
  const run = [];
  const cursor = new Date(date);
  const start = parseDate(epoch);
  while (true) {
    const base = candidate(cursor, count);
    if (cursor <= start) { prev = base; break; }
    const memo = dateKey(cursor) + ':' + count;
    if (cache.has(memo)) { prev = cache.get(memo); break; }
    const prior = new Date(cursor);
    prior.setDate(prior.getDate() - 1);
    const alternate = candidate(prior, count);
    if (base !== alternate && base !== (alternate + 1) % count) { prev = base; break; }
    run.push(base);
    cursor.setDate(cursor.getDate() - 1);
  }
  for (const index of run.reverse()) prev = index === prev ? (index + 1) % count : index;
  if (cache.size > 1_024) cache.clear();
  cache.set(key, prev);
  return prev;
}

export function onThisDay(photos, today) {
  const key = dateKey(today);
  if (!key) return null;
  const candidate = photos.filter((p) => typeof p.taken === 'string' && p.taken.slice(5, 10) === key.slice(5) && p.taken.slice(0, 4) < key.slice(0, 4))
    .sort((a, b) => Number(!!b.best) - Number(!!a.best) || a.taken.localeCompare(b.taken) || String(a.id).localeCompare(String(b.id)))[0];
  return candidate ? { photo: candidate, years: Number(key.slice(0, 4)) - Number(candidate.taken.slice(0, 4)) } : null;
}
