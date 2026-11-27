// R-40、R-41、R-42、R-47 首页运动与指针反馈
import { make } from '../lib/dom.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 768px)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const ease = (name) => getComputedStyle(document.documentElement).getPropertyValue('--ease-' + name).trim();
const order = ['hero', 'days', 'next', 'song', 'last', 'cal', 'letter', 'album', 'map', 'thing', 'wish', 'stats', 'timeline'];

export function tiltCard(card) {
  const glow = make('span', '', 'card-glow');
  glow.setAttribute('aria-hidden', 'true');
  card.append(glow);
  let frame = 0, x = 0, y = 0, tx = 0, ty = 0, pressed = false;
  function tick() {
    x += (tx - x) * .15;
    y += (ty - y) * .15;
    card.style.transform = `perspective(1000px) rotateX(${x}deg) rotateY(${y}deg)`;
    frame = Math.abs(tx - x) + Math.abs(ty - y) > .01 ? requestAnimationFrame(tick) : 0;
  }
  card.addEventListener('pointermove', (event) => {
    if (!fine.matches || reduced.matches || event.pointerType !== 'mouse') return;
    const { left, top } = card.getBoundingClientRect();
    const px = event.clientX - left, py = event.clientY - top;
    glow.style.transform = `translate(${px - 210}px,${py - 210}px)`;
    if (pressed) return;
    const limit = card.offsetWidth > 600 ? 1.2 : 2.5;
    const relative = (value) => Math.max(-1, Math.min(1, value * 2 - 1));
    tx = -limit * relative(py / card.offsetHeight);
    ty = limit * relative(px / card.offsetWidth);
    card.style.transition = '';
    if (!frame) frame = requestAnimationFrame(tick);
  });
  const reset = () => {
    cancelAnimationFrame(frame);
    frame = x = y = tx = ty = 0;
    pressed = false;
    card.style.transition = reduced.matches ? '' : `transform 450ms ${ease('out')}`;
    card.style.transform = 'none';
  };
  card.addEventListener('pointerleave', reset);
  card.addEventListener('pointerdown', () => { pressed = true; cancelAnimationFrame(frame); frame = 0; });
  card.addEventListener('pointerup', () => { pressed = false; });
  card.addEventListener('pointercancel', reset);
  reduced.addEventListener('change', reset);
  fine.addEventListener('change', reset);
}

function rollDays(card, delay) {
  try {
    const unit = localStorage.getItem('lb.unit');
    if (unit && unit !== 'day') return;
  } catch { /* 存储不可用时按默认单位显示。 */ }
  const output = card.querySelector('#days');
  const formatted = output.textContent;
  const target = Number(formatted.replace(/[^0-9]/g, ''));
  if (!formatted || !target) return;
  const formatter = new Intl.NumberFormat('en-US');
  const shadow = make('b', '0');
  shadow.className = 'rolling-days';
  shadow.setAttribute('aria-hidden', 'true');
  const font = getComputedStyle(output).fontSize;
  shadow.style.fontSize = font;
  output.parentElement.style.position = 'relative';
  output.style.visibility = 'hidden';
  output.after(shadow);
  const easing = shadow.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1000, delay, easing: ease('expo') });
  const restore = () => { output.style.visibility = ''; shadow.remove(); easing.cancel(); };
  const unitObserver = new MutationObserver(restore);
  unitObserver.observe(output, { childList: true });
  easing.finished.catch(() => {}).finally(() => { unitObserver.disconnect(); restore(); });
  function tick() {
    if (!shadow.isConnected) return;
    if (easing.playState === 'finished' || reduced.matches || card.closest('[hidden]')) {
      restore();
      return;
    }
    const progress = easing.effect.getComputedTiming().progress ?? 0;
    const value = formatter.format(Math.round(target * progress));
    if (shadow.textContent !== value) {
      shadow.textContent = value;
      const available = output.offsetWidth;
      const needed = shadow.offsetWidth;
      shadow.style.scale = available > 0 && needed > available ? (available / needed) + ' 1' : '';
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export function homeEntrance(home, { afterOpening = false } = {}) {
  const cards = order.map((name) => home.querySelector('.' + name));
  cards.forEach(tiltCard);
  const inMotion = new Set();
  const queue = new Set(cards);
  function reveal(group, animate = true) {
    group.forEach((card, index) => {
      card.classList.remove('motion-card');
      queue.delete(card);
      const delay = index * 50;
      if (!animate || reduced.matches) return;
      const anim = card.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 560, delay, easing: ease('out'), fill: 'backwards' });
      inMotion.add(anim);
      anim.finished.catch(() => {}).finally(() => inMotion.delete(anim));
      if (!afterOpening && card.classList.contains('days')) rollDays(card, delay + 120);
    });
  }
  if (!reduced.matches) cards.forEach((card) => card.classList.add('motion-card'));
  const observer = new IntersectionObserver((entries) => {
    const group = cards.filter((card) => queue.has(card) && entries.some((entry) => entry.target === card && entry.isIntersecting));
    reveal(group);
    group.forEach((card) => observer.unobserve(card));
  }, { rootMargin: '0px 0px -8% 0px' });
  const first = cards.filter((card) => card.getBoundingClientRect().top < innerHeight);
  reveal(first, !afterOpening);
  queue.forEach((card) => observer.observe(card));
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    for (const animation of inMotion) animation.cancel();
    reveal([...queue]);
    observer.disconnect();
  });
}

export function timelineEntrance(timeline) {
  timeline.dataset.animated = '';
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    if (!reduced.matches) {
      timeline.classList.add('timeline-running');
      const dots = [...timeline.querySelectorAll('.dot-marker')];
      dots.forEach((dot, i) => dot.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], {
        duration: 240, delay: i * 60, fill: 'backwards', easing: ease('out'),
      }));
    } else timeline.classList.remove('timeline-running');
    timeline.classList.add('timeline-drawn');
    observer.disconnect();
  }, { rootMargin: '0px 0px -8% 0px' });
  observer.observe(timeline);
}

const localScript = (src) => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = new URL('../../vendor/gsap/' + src, import.meta.url);
  script.onload = resolve;
  script.onerror = reject;
  document.head.append(script);
});
let motionLib;

export function heroParallax(home) {
  let current, epoch = 0;
  const hero = home.querySelector('.hero');
  const image = hero.querySelector('img');
  const refresh = async () => {
    const revision = ++epoch;
    current?.revert();
    current = null;
    if (home.hidden || reduced.matches || !wide.matches) return;
    motionLib ??= localScript('gsap.min.js').then(() => localScript('ScrollTrigger.min.js')).catch(() => null);
    await motionLib;
    if (revision !== epoch || !window.gsap || !window.ScrollTrigger) return;
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);
    current = gsap.context(() => {
      gsap.fromTo(image, { scale: 1.08, y: 0, transformOrigin: 'center top' }, {
        scale: 1.08, y: 60, ease: 'none',
        scrollTrigger: { trigger: hero, start: 0, end: 'bottom top', scrub: .4, invalidateOnRefresh: true },
      });
    }, hero);
  };
  wide.addEventListener('change', refresh);
  reduced.addEventListener('change', refresh);
  return refresh;
}
