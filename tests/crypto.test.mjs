// R-80、R-81、R-103 Node 和浏览器加解密互通
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from 'playwright';
import { encryptContent, decryptContent } from '../tools/crypto.mjs';

const password = String(randomInt(1_000_000)).padStart(6, '0');
const wrong = String((Number(password) + 1) % 1_000_000).padStart(6, '0');
const payload = { love: { welcome: '\u4f60\u597d' }, copy: {}, photos: [{ w: 480 }], audio: [] };
const configuredBrowser = process.env.LB_BROWSER;
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

test('v1 authenticates packed content and rotates IV while reusing the salt', async () => {
  const first = await encryptContent(payload, password);
  const second = await encryptContent(payload, password, first.parameters);
  assert.deepEqual(first.parameters, second.parameters);
  assert.equal(first.parameters.iter, 600_000);
  assert.equal(Buffer.from(first.parameters.salt, 'base64').length, 16);
  assert.notDeepEqual(first.bytes.subarray(0, 12), second.bytes.subarray(0, 12));
  assert.deepEqual(await decryptContent(first.bytes, password, first.parameters), payload);
  await assert.rejects(decryptContent(first.bytes, wrong, first.parameters));
  const corrupt = Buffer.from(first.bytes);
  corrupt[corrupt.length - 1] ^= 1;
  await assert.rejects(decryptContent(corrupt, password, first.parameters));
});

test('Chromium decrypts Node output, retaining a nonextractable key', async () => {
  const first = await encryptContent(payload, password);
  const browser = await chromium.launch({ executablePath: configuredBrowser || (process.platform === 'win32' ? edge : undefined) });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost:4175/**', async (route) => {
      const module = new URL(route.request().url()).pathname === '/crypto.js';
      return route.fulfill(module
        ? { contentType: 'text/javascript', body: await readFile(new URL('../js/lib/crypto.js', import.meta.url)) }
        : { contentType: 'text/html', body: '<!doctype html><title>Crypto test</title>' });
    });
    await page.goto('http://localhost:4175/');
    const actual = await page.evaluate(async ({ secret, parameters, bytes }) => {
      const { deriveKey, unpackContent } = await import('/crypto.js');
      const key = await deriveKey(secret, parameters);
      return { content: await unpackContent(Uint8Array.from(bytes), key), extractable: key.extractable };
    }, { secret: password, parameters: first.parameters, bytes: [...first.bytes] });
    assert.deepEqual(actual, { content: payload, extractable: false });
  } finally {
    await browser.close();
  }
});
