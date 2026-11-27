// R-63 天数卡单位切换与更新
import { byId } from '../lib/dom.js';
import { dayNumber, parseDate } from '../lib/dates.js';
import { siteNow } from '../lib/site-time.js';

const units = ['day', 'hour', 'minute', 'beat'];
const format = new Intl.NumberFormat('en-US');
const read = (name) => {
  try { return localStorage.getItem(name); } catch { return null; }
};
const write = (name, value) => {
  try { localStorage.setItem(name, value); } catch { /* 存储关闭时仍可切换。 */ }
};

export function attachUnits(love, labels) {
  const start = parseDate(love.start);
  if (!start) return () => {};
  const card = byId('days').closest('.days');
  const output = byId('days');
  const unit = byId('days-unit');
  const hint = byId('days-hint');
  let index = Math.max(0, units.indexOf(read('lb.unit')));
  let timer;
  let animating = false;
  card.setAttribute('role', 'button');
  card.tabIndex = 0;
  output.parentElement.setAttribute('aria-live', 'polite');
  hint.textContent = labels.tapHint ?? '';
  hint.hidden = !labels.tapHint || read('lb.unitHint') === '1';
  const size = () => {
    const row = output.parentElement;
    if (row.clientWidth <= 0) return;
    output.style.fontSize = '';
    const available = row.clientWidth - (unit.hidden ? 0 : unit.offsetWidth + 10);
    const base = parseFloat(getComputedStyle(output).fontSize);
    const min = matchMedia('(min-width: 1100px)').matches ? 56 : 40;
    for (let px = Math.floor(base); px > min && output.getBoundingClientRect().width > available; px -= 2) {
      output.style.fontSize = Math.max(min, px - 2) + 'px';
    }
    if (output.getBoundingClientRect().width > available) output.textContent = output.textContent.replaceAll(',', '\u2009');
  };
  function update() {
    const now = siteNow();
    const minutes = Math.floor((Number(now) - Number(start)) / 60000);
    const values = [dayNumber(start, now), Math.floor(minutes / 60), minutes, minutes * 75];
    const value = values[index];
    output.textContent = value == null || value < 0 ? '' : format.format(value);
    unit.textContent = labels.units?.[units[index]] ?? '';
    unit.hidden = !unit.textContent;
    size();
    clearTimeout(timer);
    if (!document.hidden && index > 0) timer = setTimeout(update, 60_000);
  }
  async function toggle() {
    if (animating) return;
    animating = true;
    const group = output.parentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ease = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
    if (!reduced) await group.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-12px)' }], { duration: 200, easing: ease, fill: 'none' }).finished.catch(() => {});
    index = (index + 1) % units.length;
    write('lb.unit', units[index]);
    write('lb.unitHint', '1');
    hint.hidden = true;
    update();
    if (!reduced) await group.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1 }], { duration: 200, easing: ease }).finished.catch(() => {});
    animating = false;
  }
  card.addEventListener('click', toggle);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void toggle(); }
  });
  document.addEventListener('visibilitychange', update);
  const observer = new ResizeObserver(size);
  observer.observe(output.parentElement);
  update();
  return update;
}
