// R-54、R-55、R-56 设备密钥与站点偏好清理
import { clearOfflineEnvelope } from '../lib/pwa.js';

const database = 'lb.device';
const store = 'keys';
const current = 'active';
export const lifespan = 30 * 24 * 60 * 60 * 1000;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(mode, run) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = run(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const loadDevice = () => transact('readonly', (data) => data.get(current)).catch(() => undefined);
export const removeDevice = () => transact('readwrite', (data) => data.delete(current));
export function remember(key, salt, now = Date.now()) {
  return transact('readwrite', (data) => data.put({ key, salt, expires: now + lifespan }, current)).catch(() => undefined);
}

export async function forget() {
  await removeDevice().catch(() => undefined);
  await clearOfflineEnvelope();
  try {
    for (const name of Object.keys(localStorage)) if (name.startsWith('lb.')) localStorage.removeItem(name);
  } catch { /* 存储被浏览器关闭时仍返回密码页。 */ }
  try {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const key of await cache.keys()) {
        if (new URL(key.url).origin === location.origin && new URL(key.url).pathname.endsWith('/data.enc')) await cache.delete(key);
      }
    }
  } catch { /* 缓存不可用时不影响退出。 */ }
}
