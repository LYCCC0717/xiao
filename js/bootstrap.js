// R-15、R-50 至 R-56 解锁入口
import { start } from './main.js';
import { deriveKey, unpackContent } from './lib/crypto.js';
import { byId, make } from './lib/dom.js';
import { forget, loadDevice, remember, removeDevice } from './lock/device.js';
import { opening } from './lock/opening.js';
import { attachPrompt } from './lock/prompt.js';
import { registerPwa, siteNotices } from './lib/pwa.js';

async function request(path, format) {
  const res = await fetch(new URL('../' + path, import.meta.url), { cache: 'no-cache', credentials: 'same-origin' });
  if (!res.ok) throw new Error('Cannot load content');
  return res[format]();
}

async function envelope() {
  return Promise.all([request('crypto.json', 'json'), request('data.enc', 'arrayBuffer')]);
}

function footer(copy) {
  const labels = copy?.home ?? {};
  if (!labels.forget) return;
  const area = make('div', null, 'forget-area');
  const tagline = make('p', labels.footer);
  const openPrompt = make('button', labels.forget);
  openPrompt.type = 'button';
  const dialog = make('dialog', null, 'forget-dialog');
  const message = make('p', labels.forgetConfirm);
  message.id = 'forget-description';
  dialog.setAttribute('aria-labelledby', message.id);
  const form = make('form');
  form.method = 'dialog';
  const cancel = make('button', labels.forgetNo);
  cancel.value = 'cancel';
  cancel.autofocus = true;
  const confirm = make('button', labels.forgetYes);
  confirm.value = 'confirm';
  form.append(cancel, confirm);
  dialog.append(message, form);
  area.append(tagline, openPrompt, dialog);
  area.style.gridColumn = '1 / -1';
  byId('home-view').append(area);
  openPrompt.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'confirm') return;
    await forget();
    history.replaceState(null, '', location.pathname + location.search + '#/');
    location.reload();
  });
}

function enter(content, options) {
  start(content, options);
  footer(content.copy);
  siteNotices(content.copy);
}

async function boot() {
  const { PUBLIC_COPY = {} } = await import('./public-copy.js').catch(() => ({}));
  if (globalThis.crypto?.subtle) {
    const device = await loadDevice();
    if (device && Date.now() < device.expires) {
      const current = await envelope().catch(() => null);
      if (current) {
        const [parameters, bytes] = current;
        const content = device.salt === parameters.salt ? await unpackContent(bytes, device.key).catch(() => null) : null;
        if (content) {
          await remember(device.key, device.salt);
          enter(content);
          return;
        }
        await removeDevice().catch(() => undefined);
      }
    } else if (device) await removeDevice().catch(() => undefined);
  }
  attachPrompt(PUBLIC_COPY.lock ?? {}, async (password) => {
    const current = await envelope().catch(() => null);
    if (!current) return 'loadFail';
    const [parameters, bytes] = current;
    let key, content;
    try {
      key = await deriveKey(password, parameters);
      content = await unpackContent(bytes, key);
    } catch { return 'wrong'; }
    await remember(key, parameters.salt);
    void opening(content, PUBLIC_COPY.skip, () => enter(content, { afterOpening: true }));
    return '';
  });
}

registerPwa();
void boot();
