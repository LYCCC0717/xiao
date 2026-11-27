// R-80、R-81 构建端加解密
import { createCipheriv, createDecipheriv, pbkdf2, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';

const derive = promisify(pbkdf2);
const pack = promisify(gzip);
const unpack = promisify(gunzip);
const version = { v: 1, kdf: 'PBKDF2-SHA256', iter: 600_000 };

async function keyFrom(password, parameters) {
  const salt = Buffer.from(parameters?.salt ?? '', 'base64');
  if (!/^\d{6}$/.test(password) || parameters?.v !== version.v || parameters.kdf !== version.kdf ||
      parameters.iter !== version.iter || salt.length !== 16 || salt.toString('base64') !== parameters.salt) {
    throw new Error('密码格式或加密参数无效');
  }
  return derive(password, salt, parameters.iter, 32, 'sha256');
}

export async function encryptContent(content, password, previous) {
  const parameters = { ...version, salt: previous?.salt ?? randomBytes(16).toString('base64') };
  const key = await keyFrom(password, parameters);
  try {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const compressed = await pack(Buffer.from(JSON.stringify(content)));
    const bytes = Buffer.concat([iv, cipher.update(compressed), cipher.final(), cipher.getAuthTag()]);
    return { parameters, bytes };
  } finally {
    key.fill(0);
  }
}

export async function decryptContent(input, password, parameters) {
  const bytes = Buffer.from(input);
  if (bytes.length < 29) throw new Error('加密文件不完整');
  const key = await keyFrom(password, parameters);
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(-16));
    const compressed = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
    return JSON.parse((await unpack(compressed)).toString('utf8'));
  } finally {
    key.fill(0);
  }
}
