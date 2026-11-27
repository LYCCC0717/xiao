// R-53、R-56 开场仅在解锁后以 DOM 和内存渲染
import { byId, make } from '../lib/dom.js';
import { dayNumber } from '../lib/dates.js';
import { siteNow } from '../lib/site-time.js';

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const label = new Intl.NumberFormat('en-US');
const opacity = (start, end) => [{ opacity: start }, { opacity: end }];

export async function opening(content, skipText, enter) {
  const layer = byId('opening');
  const lock = byId('lock');
  const heading = byId('opening-names');
  const counter = byId('opening-count');
  const welcome = byId('opening-welcome');
  const skip = byId('opening-skip');
  const { love, copy } = content;
  const names = [love?.names?.me, love?.names?.her].filter(Boolean);
  const day = dayNumber(love?.start, siteNow());
  const phrase = String(love?.welcome ?? '').slice(0, 40);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const style = getComputedStyle(document.documentElement);
  const out = style.getPropertyValue('--ease-out').trim();
  const inout = style.getPropertyValue('--ease-in-out').trim();
  const format = copy?.opening?.days ?? copy?.moments?.summary ?? '';
  let complete = false;
  let mounted = false;
  let frame = 0;
  const moves = [];
  const timers = [];
  const wait = (fn, ms) => timers.push(setTimeout(fn, ms));
  const animate = (node, keyframes, duration, easing = out, start = 0) => {
    const effect = node.animate(keyframes, { duration, easing, delay: start, fill: 'both' });
    moves.push(effect);
    return effect.finished.catch(() => {});
  };
  function mount() {
    if (mounted) return;
    mounted = true;
    enter();
    window.scrollTo(0, 0);
  }
  async function finish(early) {
    if (complete) return;
    complete = true;
    for (const timer of timers) clearTimeout(timer);
    cancelAnimationFrame(frame);
    layer.removeEventListener('click', stop);
    document.removeEventListener('keydown', stop);
    if (early) {
      for (const animation of moves) animation.cancel();
      mount();
      lock.hidden = true;
      await animate(layer, opacity(1, 0), 280);
    }
    lock.hidden = true;
    layer.hidden = true;
    for (const animation of moves) animation.cancel();
    heading.replaceChildren();
    counter.replaceChildren();
    welcome.replaceChildren();
  }
  function stop(event) { event.preventDefault(); void finish(true); }

  heading.replaceChildren(...(names.length === 2
    ? [document.createTextNode(names[0]), make('em', '&'), document.createTextNode(names[1])]
    : names.map((text) => document.createTextNode(text))));
  const number = make('b', day === null ? '' : '0');
  const [before, after = ''] = format.split('{d}');
  counter.replaceChildren(...(day !== null && format ? [document.createTextNode(before), number, document.createTextNode(after)] : []));
  const letters = [...phrase].slice(0, 14).map((ch) => make('span', ch));
  welcome.replaceChildren(...letters);
  skip.textContent = skipText ?? '';
  skip.hidden = !skipText;
  await Promise.race([
    Promise.allSettled([
      document.fonts.load('900 54px "Noto Serif SC"', names.join('')),
      document.fonts.load('30px "Ma Shan Zheng"', phrase),
    ]),
    delay(800),
  ]);
  layer.hidden = false;
  layer.addEventListener('click', stop);
  document.addEventListener('keydown', stop);
  const panels = [byId('topbar'), byId('home-view')];
  if (reduced) {
    lock.hidden = true;
    number.textContent = day === null ? '' : label.format(day);
    wait(async () => {
      if (complete) return;
      mount();
      await animate(layer, opacity(1, 0), 300);
      await finish(false);
    }, 900);
    return;
  }
  const desktop = matchMedia('(min-width: 1100px)').matches;
  animate(lock, opacity(1, 0), 240).then(() => { lock.hidden = true; });
  animate(heading, [
    { opacity: 0, transform: 'translateY(10px)', ...(desktop ? { filter: 'blur(6px)' } : {}) },
    { opacity: 1, transform: 'translateY(0)', ...(desktop ? { filter: 'blur(0px)' } : {}) },
  ], 600, out, 200);
  animate(counter, opacity(0, 1), 240, out, 400);
  letters.forEach((node, i) => animate(node, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], 260, out, 600 + i * 90));
  const started = performance.now();
  if (day !== null) {
    const count = (now) => {
      const t = Math.min(1, Math.max(0, (now - started - 400) / 1200));
      number.textContent = label.format(t === 1 ? day : Math.round(day * (1 - 2 ** (-10 * t))));
      if (t < 1) frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
  }
  wait(async () => {
    if (complete) return;
    mount();
    const flags = panels.filter((node) => !node.hidden);
    await Promise.all([
      animate(layer, opacity(1, 0), 700, inout),
      ...flags.map((node) => animate(node, [{ transform: 'translateY(100vh)' }, { transform: 'translateY(0)' }], 700, inout)),
    ]);
    await finish(false);
  }, 2300);
}
