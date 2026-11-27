// R-62 完整版纪念日花瓣，每个日期只播放一次
import { make } from '../lib/dom.js';

const paths = [
  'M12 2C7 3 1 9 2 15s8 8 13 4c4-3 6-10 4-16-3 3-5 3-7-1Z',
  'M11 2C8 5 3 5 2 10c-2 6 4 12 9 12s10-4 10-11c0-4-4-7-6-9l-2 4Z',
  'M14 1c-1 4-5 3-9 7-6 6-1 14 5 14 5 0 9-7 10-12 1-5-1-8-2-9l-2 5Z',
];
const rand = (a, b) => a + Math.random() * (b - a);
let last;

export function showPetals(day) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || last === day) return;
  try {
    if (localStorage.getItem('lb.petals') === day) return;
    localStorage.setItem('lb.petals', day);
  } catch { /* 存储不可用时仍限制本次页面内播放一次。 */ }
  last = day;
  const layer = make('div', null, 'petals');
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const colors = ['rose', 'petal-pale', 'gold'];
  const count = matchMedia('(max-width: 520px)').matches ? 8 : 12;
  const animations = [];
  for (let i = 0; i < count; i++) {
    const size = rand(14, 26);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[i % paths.length]);
    path.style.fill = 'var(--' + colors[Math.floor(rand(0, 3))] + ')';
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.style.left = rand(0, 100) + '%';
    svg.append(path);
    layer.append(svg);
    const delay = rand(0, 1200), duration = rand(3200, Math.min(4400, 5000 - delay));
    const angle = rand(90, 240) * (i % 2 ? -1 : 1);
    const travel = innerHeight + 26;
    const sway = rand(14, 30) * (i % 2 ? -1 : 1);
    const frame = (offset, x, opacity = 1) => ({
      offset, opacity, transform: `translate(${x}px,${travel * offset}px) rotate(${angle * offset}deg)`,
    });
    animations.push(svg.animate([frame(0, 0), frame(.24, sway), frame(.52, -sway), frame(1 - 600 / duration, sway), frame(1, 0, 0)], {
      duration, delay, fill: 'both',
    }));
  }
  const clean = () => { layer.remove(); reduced.removeEventListener('change', clean); };
  reduced.addEventListener('change', clean, { once: true });
  Promise.allSettled(animations.map((animation) => animation.finished)).then(clean);
}
