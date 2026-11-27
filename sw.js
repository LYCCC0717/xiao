// R-55、R-94 离线外壳、成对缓存加密内容、限制媒体数量
importScripts('./sw-assets.js');
const { LB_VERSION, LB_SHELL } = self;
const shellName = 'lb.shell.' + LB_VERSION;
const mediaName = 'lb.media.v1';
const envelopeName = 'lb.envelope.v1';
const scope = self.registration.scope;
const at = (file) => new URL(file, scope).href;
const shell = new Set(LB_SHELL.map(at));
const bundleKey = at('data.enc');
let pendingEnvelope, time = 0, epoch = 0;
let mediaQueue = Promise.resolve();

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(shellName).then((cache) => cache.addAll([...shell].map((url) => new Request(url, { cache: 'reload' })))));
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('lb.shell.') && name !== shellName).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', (event) => {
  if (event.data === 'LB_ACTIVATE') event.waitUntil(self.skipWaiting());
  if (event.data === 'LB_DROP_ENVELOPE') {
    epoch++;
    pendingEnvelope = undefined;
    event.waitUntil(caches.delete(envelopeName).then(() => event.ports[0]?.postMessage('ok')));
  }
});

async function networkEnvelope(version) {
  const cache = await caches.open(envelopeName);
  try {
    const [crypto, data] = await Promise.all(['crypto.json', 'data.enc'].map((file) => fetch(at(file), { cache: 'no-store' })));
    if (!crypto.ok || !data.ok) throw new Error('Missing envelope');
    const metadata = JSON.stringify(await crypto.json());
    if (version !== epoch) throw new Error('Envelope cleared');
    const response = new Response(await data.arrayBuffer(), { headers: { 'Content-Type': 'application/octet-stream', 'X-LB-Parameters': metadata } });
    if (version === epoch) await cache.put(bundleKey, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const fallback = version === epoch && await cache.match(bundleKey);
    if (!fallback) throw error;
    return fallback;
  }
}

function envelope() {
  if (!pendingEnvelope || Date.now() - time > 850) {
    time = Date.now();
    pendingEnvelope = networkEnvelope(epoch);
  }
  return pendingEnvelope;
}

async function content(file) {
  try {
    const bundle = await envelope();
    if (file === 'crypto.json') return new Response(bundle.headers.get('X-LB-Parameters'), { headers: { 'Content-Type': 'application/json' } });
    return bundle.clone();
  } catch {
    pendingEnvelope = undefined;
    return new Response(null, { status: 503 });
  }
}

function rangeResponse(request, source) {
  const range = request.headers.get('Range');
  if (!range) return source;
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match) return new Response(null, { status: 416 });
  return source.arrayBuffer().then((buffer) => {
    const size = buffer.byteLength;
    const start = Number(match[1]), end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    return new Response(buffer.slice(start, end + 1), { status: 206, headers: {
      'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes', 'Content-Type': source.headers.get('Content-Type') ?? 'application/octet-stream',
    } });
  });
}

async function media(request) {
  const cache = await caches.open(mediaName);
  const match = await cache.match(request.url);
  if (match) return rangeResponse(request, match);
  const response = await fetch(request.url);
  if (response.status !== 200) return response;
  const copy = response.clone();
  mediaQueue = mediaQueue.catch(() => {}).then(async () => {
    await cache.put(request.url, copy);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - 300)).map((key) => cache.delete(key)));
  });
  await mediaQueue.catch(() => {});
  return rangeResponse(request, response);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url), plain = url.origin + url.pathname;
  const filename = plain.slice(scope.length);
  if (filename === 'data.enc' || filename === 'crypto.json') {
    event.respondWith(content(filename));
  } else if (/^media\/[pa]\/[a-f0-9]{16}(?:-[a-z0-9]+)?\.(?:webp|m4a)$/.test(filename)) {
    event.respondWith(media(request));
  } else if (request.mode === 'navigate' || shell.has(plain)) {
    const key = request.mode === 'navigate' ? at('index.html') : plain;
    event.respondWith(caches.open(shellName).then(async (cache) => await cache.match(key) || fetch(request)));
  }
});
