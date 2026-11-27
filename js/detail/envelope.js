// R-39b、R-46 首次拆信封的分段动画
import { make } from '../lib/dom.js';

const ns = 'http://www.w3.org/2000/svg';
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const out = 'cubic-bezier(.22,1,.36,1)';
const both = 'cubic-bezier(.65,0,.35,1)';
const cuts = [
  ['M18 18L5 29A17 17 0 0 1 13 2Z', -16, 0, -20],
  ['M18 18L13 2A17 17 0 0 1 34 15Z', 10, -13, 12],
  ['M18 18L34 15A17 17 0 0 1 5 29Z', 13, 9, 16],
];

export function readOpened() {
  try {
    const value = JSON.parse(localStorage.getItem('lb.opened') || '[]');
    return Array.isArray(value) ? value.filter(Number.isSafeInteger) : [];
  } catch { return []; }
}

export function markOpened(number) {
  try { localStorage.setItem('lb.opened', JSON.stringify([...new Set([...readOpened(), number])])); }
  catch { /* 无法记住时本次仍可以阅读。 */ }
}

export function envelopeMotion(reader, letter, label) {
  const screen = make('button', null, 'envelope-screen');
  screen.type = 'button';
  screen.setAttribute('aria-label', label ?? '');
  const body = make('span', null, 'opening-envelope paper-texture');
  const front = make('span', null, 'envelope-front');
  const flap = make('span', null, 'envelope-flap');
  const slip = make('span', letter.to, 'envelope-slip paper-texture');
  const seal = document.createElementNS(ns, 'svg');
  seal.setAttribute('viewBox', '0 0 36 36');
  seal.setAttribute('aria-hidden', 'true');
  seal.classList.add('envelope-seal');
  for (const [d] of cuts) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    seal.append(path);
  }
  body.append(slip, flap, front, seal);
  screen.append(body);
  let live = false, effects = [], timer;
  const add = (node, frames, duration, delay, easing = out) => {
    effects.push(node.animate(frames, { duration, delay, easing, fill: 'forwards' }));
  };
  const cleanup = () => {
    clearTimeout(timer);
    document.removeEventListener('keydown', skipKeyboard);
    motion.removeEventListener('change', skipReduced);
    for (const effect of effects) effect.cancel();
    screen.remove();
  };
  function finish() {
    if (!live) return;
    live = false;
    const focused = document.activeElement === screen;
    cleanup();
    reader.hidden = false;
    if (focused) reader.focus({ preventScroll: true });
  }
  function skipKeyboard(event) {
    if (event.key === 'Escape') finish();
  }
  function skipReduced() {
    if (motion.matches) finish();
  }
  return {
    screen,
    cleanup,
    start() {
      markOpened(letter.no);
      if (motion.matches) { screen.remove(); reader.hidden = false; return; }
      live = true;
      screen.focus({ preventScroll: true });
      screen.addEventListener('click', finish);
      document.addEventListener('keydown', skipKeyboard);
      motion.addEventListener('change', skipReduced);
      add(seal, [{ transform: 'scale(1)' }, { transform: 'scale(.94)' }, { transform: 'scale(1)' }], 160, 0);
      [...seal.children].forEach((path, i) => {
        const [, x, y, rotation] = cuts[i];
        add(path, [{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px,${y}px) rotate(${rotation}deg)`, opacity: 0 }], 380, 160);
      });
      add(flap, [{ transform: 'rotateX(0)' }, { transform: 'rotateX(180deg)' }], 520, 360, both);
      timer = setTimeout(() => { flap.style.zIndex = '0'; }, 620);
      add(slip, [{ transform: 'translateY(0)' }, { transform: 'translateY(-60%)' }], 600, 760);
      add(front, [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(40px)', opacity: 0 }], 500, 1300, both);
      add(body, [{ opacity: 1 }, { opacity: 0 }], 500, 1300, both);
      add(slip, [{ scale: 1 }, { scale: 1.16 }], 500, 1300, both);
      effects.at(-1).finished.then(finish, () => {});
    },
  };
}
