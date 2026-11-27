// R-15、R-54、R-56、R-81 浏览器解密和密钥派生
export async function deriveKey(password, parameters) {
  const salt = Uint8Array.from(atob(parameters?.salt ?? ''), (ch) => ch.charCodeAt(0));
  if (!/^\d{6}$/.test(password) || parameters?.v !== 1 || parameters.kdf !== 'PBKDF2-SHA256' ||
      parameters.iter !== 600_000 || salt.length !== 16) {
    throw new Error('Invalid encryption parameters');
  }
  const subtle = globalThis.crypto.subtle;
  const input = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: parameters.iter, salt }, input,
    { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

export async function unpackContent(input, key) {
  const bytes = new Uint8Array(input);
  if (bytes.length < 29) throw new Error('Incomplete encrypted content');
  const gzip = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
  const stream = new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
