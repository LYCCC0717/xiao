// R-48、R-51、R-52 密码输入和反馈
import { byId, txt } from '../lib/dom.js';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const curve = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function attachPrompt(copy, unlock) {
  const lock = byId('lock');
  const input = byId('lock-input');
  const row = byId('lock-dots');
  const retry = byId('lock-retry');
  const digits = [...row.children];
  let busy = false;
  for (const key of ['title', 'hint', 'footer', 'retry']) txt('lock-' + key, copy[key]);
  function showLength(length) {
    digits.forEach((node, i) => {
      if (i < length && !node.classList.contains('on') && !reduce()) {
        node.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1)' }], { duration: 140, easing: curve('--ease-out') });
      }
      node.classList.toggle('on', i < length);
    });
  }
  async function accept(next, isRetry = false) {
    if (busy) return;
    input.value = next.replace(/\D/g, '').slice(0, 6);
    showLength(input.value.length);
    if (!isRetry && input.value !== '') {
      txt('lock-error', '');
      retry.hidden = true;
    }
    if (input.value.length !== 6) return;
    busy = true;
    input.readOnly = true;
    row.style.opacity = '.5';
    let result;
    try { result = await unlock(input.value); }
    catch { result = 'loadFail'; }
    row.style.opacity = '';
    if (result === 'wrong' && !reduce()) {
      await row.animate([0, -8, 8, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 280, easing: curve('--ease-in-out') }).finished.catch(() => {});
    }
    if (result !== 'loadFail') {
      input.value = '';
      if (result) showLength(0);
    }
    if (result) txt('lock-error', copy[result]);
    retry.hidden = result !== 'loadFail' || !copy.retry;
    input.readOnly = false;
    busy = false;
    if (result === 'wrong') input.focus();
  }
  input.addEventListener('input', () => accept(input.value));
  input.addEventListener('paste', (event) => {
    event.preventDefault();
    if (!busy) accept(event.clipboardData?.getData('text') ?? '');
  });
  retry.addEventListener('click', () => accept(input.value, true));
  lock.hidden = false;
  if (!globalThis.crypto?.subtle) {
    byId('lock-entry').hidden = true;
    txt('lock-error', copy.noCrypto);
  } else input.focus();
}
