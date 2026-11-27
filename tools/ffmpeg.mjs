// R-88、R-97 查找 FFmpeg，兼容 Windows 新更新的 PATH
import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function findFFmpeg() {
  if (process.env.LB_FFMPEG) return process.env.LB_FFMPEG;
  const win = process.platform === 'win32';
  const binary = win ? 'ffmpeg.exe' : 'ffmpeg';
  try { await run(binary, ['-version'], { windowsHide: true }); return binary; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!win) return null;
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetEnvironmentVariable('Path','User'); [Environment]::GetEnvironmentVariable('Path','Machine')"], { windowsHide: true });
  for (const directory of stdout.split(/[;\r\n]+/).map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean)) {
    const full = path.join(directory.replace(/%([^%]+)%/g, (token, key) => process.env[key] || token), binary);
    try { await access(full); return full; }
    catch (error) { if (!['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) throw error; }
  }
  return null;
}

export async function runFFmpeg(executable, args) {
  if (!executable) throw new Error('找不到 FFmpeg；安装方式：winget install ffmpeg');
  await run(executable, ['-hide_banner', '-nostdin', '-v', 'error', '-y', ...args], { windowsHide: true });
}
