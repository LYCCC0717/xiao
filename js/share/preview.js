// R-90、R-91、R-96 分享预览和系统保存
import { make } from '../lib/dom.js';
import { dateKey } from '../lib/dates.js';
import { siteNow } from '../lib/site-time.js';

const types = new Set(['days', 'map', 'year', 'quote']);
const canTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const wechat = () => /MicroMessenger/i.test(navigator.userAgent);
const btn = (name, cls = 'detail-action') => {
  const value = make('button', name, cls);
  value.type = 'button';
  value.hidden = !name;
  return value;
};

function preview(copy, blob, type, trigger) {
  const uri = URL.createObjectURL(blob);
  const name = 'our-little-world-' + type + '-' + dateKey(siteNow()) + '.png';
  const dialog = make('dialog', null, 'share-preview');
  const panel = make('div', null, 'share-panel');
  dialog.setAttribute('aria-label', copy.save || copy.close || 'Our Little World');
  dialog.dataset.shareType = type;
  const image = make('img');
  image.width = 1080;
  image.height = 1920;
  image.src = uri;
  image.alt = '';
  const controls = make('div', null, 'share-controls');
  const save = btn(copy.save);
  const close = btn(copy.close);
  close.autofocus = true;
  if (wechat()) {
    const hint = make('p', copy.wechatHint, 'share-wechat');
    hint.hidden = !copy.wechatHint;
    controls.append(hint);
  } else controls.append(save);
  controls.append(close);
  panel.append(image, controls);
  dialog.append(panel);
  document.body.append(dialog);
  save.addEventListener('click', async () => {
    const file = new File([blob], name, { type: 'image/png' });
    if (canTouch() && navigator.share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    const link = make('a');
    link.href = uri;
    link.download = name;
    panel.append(link);
    link.click();
    link.remove();
  });
  const dismiss = () => dialog.close();
  close.addEventListener('click', dismiss);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dismiss(); });
  addEventListener('hashchange', dismiss);
  dialog.addEventListener('close', () => {
    removeEventListener('hashchange', dismiss);
    dialog.remove();
    URL.revokeObjectURL(uri);
    trigger?.focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();
}

export function attachSharing({ love, copy, photos }) {
  const words = copy.share ?? {};
  const status = make('output', null, 'share-status');
  status.setAttribute('role', 'status');
  status.hidden = true;
  document.body.append(status);
  let busy = false, timer;
  document.addEventListener('site-share', async (event) => {
    const data = event.detail || {};
    if (busy || !types.has(data.type)) return;
    const trigger = event.target.closest?.('button');
    const original = trigger?.textContent;
    const path = location.hash;
    busy = true;
    clearTimeout(timer);
    status.hidden = true;
    if (trigger) {
      trigger.disabled = true;
      trigger.setAttribute('aria-busy', 'true');
      if (words.making) trigger.textContent = words.making;
    }
    try {
      const { makeShare } = await import('./draw.js');
      const blob = await makeShare(data.type, { love, copy, photos, now: siteNow() }, data);
      if (path === location.hash) preview(words, blob, data.type, trigger);
    } catch {
      status.textContent = words.failed ?? '';
      status.hidden = !words.failed;
      timer = setTimeout(() => { status.hidden = true; }, 4000);
    } finally {
      busy = false;
      if (trigger) {
        trigger.removeAttribute('aria-busy');
        trigger.disabled = false;
        trigger.textContent = original;
      }
    }
  });
}

export function attachDayShare(card, label) {
  if (!label) return;
  let hold, start, suppress, menu;
  const hide = (restore = false) => {
    menu?.remove();
    menu = null;
    if (restore) card.focus({ preventScroll: true });
  };
  const show = (x, y) => {
    hide();
    menu = make('div', null, 'share-menu');
    const action = btn(label);
    menu.append(action);
    document.body.append(menu);
    menu.style.left = Math.min(Math.max(8, x), innerWidth - menu.offsetWidth - 8) + 'px';
    menu.style.top = Math.min(Math.max(8, y), innerHeight - menu.offsetHeight - 8) + 'px';
    action.focus({ preventScroll: true });
    action.addEventListener('click', () => {
      card.dispatchEvent(new CustomEvent('site-share', { bubbles: true, detail: { type: 'days' } }));
      hide(true);
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); hide(true); }
    });
  };
  const stop = () => { clearTimeout(hold); start = null; };
  card.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    show(event.clientX || card.getBoundingClientRect().left + 14, event.clientY || card.getBoundingClientRect().top + 14);
  });
  card.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    suppress = false;
    start = [event.clientX, event.clientY];
    hold = setTimeout(() => { suppress = true; show(...start); stop(); }, 550);
  });
  card.addEventListener('pointermove', (event) => {
    if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 12) stop();
  });
  for (const name of ['pointerup', 'pointercancel', 'pointerleave']) card.addEventListener(name, stop);
  card.addEventListener('click', (event) => {
    if (suppress) { suppress = false; event.stopImmediatePropagation(); event.preventDefault(); }
  }, true);
  document.addEventListener('pointerdown', (event) => { if (menu && !menu.contains(event.target)) hide(); });
  addEventListener('hashchange', () => hide());
}
