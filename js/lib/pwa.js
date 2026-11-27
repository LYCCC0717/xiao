// R-55、R-94 至 R-96 更新提示、微信提示与离线退出
import { make } from './dom.js';

let registration, options, banner, waitingForActivation = false, reloading = false;
const worker = navigator.serviceWorker;

function showUpdate() {
  if (!registration?.waiting || !worker.controller || !options?.updateReady || banner) return;
  const target = registration.waiting;
  banner = make('div', null, 'site-notice update-notice');
  banner.setAttribute('role', 'status');
  const update = make('button', options.refresh);
  update.type = 'button';
  update.hidden = !options.refresh;
  update.addEventListener('click', () => {
    if (registration.waiting !== target) return;
    waitingForActivation = true;
    update.disabled = true;
    target.postMessage('LB_ACTIVATE');
  });
  banner.append(make('span', options.updateReady), update);
  document.getElementById('site-notices').append(banner);
}

export function registerPwa() {
  if (!worker) return;
  worker.addEventListener('controllerchange', () => {
    if (waitingForActivation && !reloading) { reloading = true; location.reload(); }
  });
  void worker.register(new URL('../../sw.js', import.meta.url), { updateViaCache: 'none' }).then((reg) => {
    registration = reg;
    showUpdate();
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      installing?.addEventListener('statechange', () => { if (installing.state === 'installed') showUpdate(); });
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void reg.update().catch(() => {});
    });
  }).catch(() => {});
}

export function siteNotices(copy = {}) {
  options = copy.common;
  showUpdate();
  const words = copy.common ?? {};
  if (!/MicroMessenger/i.test(navigator.userAgent) || !words.wechatTip) return;
  try { if (localStorage.getItem('lb.wxTip')) return; } catch { /* 仍可关闭本次提示。 */ }
  const hint = make('div', null, 'site-notice wx-notice');
  const close = make('button', '\u00d7');
  close.type = 'button';
  close.setAttribute('aria-label', copy.nav?.close ?? '');
  close.addEventListener('click', () => {
    try { localStorage.setItem('lb.wxTip', '1'); } catch { /* 存储不可用时只关闭本次。 */ }
    hint.remove();
  });
  hint.append(make('span', words.wechatTip), close);
  document.getElementById('site-notices').prepend(hint);
}

export async function clearOfflineEnvelope() {
  const controller = worker?.controller;
  if (!controller) return;
  await new Promise((resolve) => {
    const channel = new MessageChannel();
    const finish = () => { clearTimeout(timeout); channel.port1.close(); resolve(); };
    const timeout = setTimeout(finish, 1200);
    channel.port1.onmessage = finish;
    try { controller.postMessage('LB_DROP_ENVELOPE', [channel.port2]); } catch { finish(); }
  });
}
