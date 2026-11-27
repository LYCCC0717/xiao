// R-87 只读取 EXIF 的拍摄时间字段
import { parseDate } from '../js/lib/dates.js';

export function exifDate(bytes) {
  if (!bytes) return '';
  const data = bytes.subarray(bytes.subarray(0, 6).equals(Buffer.from('Exif\0\0')) ? 6 : 0);
  if (data.length < 8) return '';
  const order = data.toString('ascii', 0, 2);
  if (order !== 'II' && order !== 'MM') return '';
  const short = order === 'II' ? data.readUInt16LE.bind(data) : data.readUInt16BE.bind(data);
  const long = order === 'II' ? data.readUInt32LE.bind(data) : data.readUInt32BE.bind(data);
  if (short(2) !== 42) return '';
  function entry(offset, wanted) {
    if (offset < 8 || offset + 2 > data.length) return null;
    const count = short(offset);
    if (offset + 2 + count * 12 > data.length) return null;
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12;
      if (short(at) === wanted) return { type: short(at + 2), size: long(at + 4), offset: long(at + 8) };
    }
    return null;
  }
  const parent = entry(long(4), 0x8769);
  if (parent?.type !== 4 || parent.size !== 1) return '';
  const original = entry(parent.offset, 0x9003);
  if (original?.type !== 2 || original.size < 19 || original.offset + original.size > data.length) return '';
  const value = data.toString('ascii', original.offset, original.offset + 19);
  const capture = /^(\d{4}):(\d{2}):(\d{2}) ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d)$/.exec(value);
  if (!capture) return '';
  const [, y, m, d, time] = capture;
  const date = `${y}-${m}-${d}`;
  return parseDate(date) ? `${date}T${time}` : '';
}
