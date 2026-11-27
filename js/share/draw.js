// R-39、R-90 至 R-92 四种本地画布
import { formatDate, dayNumber } from '../lib/dates.js';
import { template } from '../lib/dom.js';
import { drawMap, orderedCities } from '../maps/draw.js';

const width = 1080, height = 1920;
const large = /^media\/p\/[a-f0-9]{16}-l\.webp$/;
const display = '"Playfair Display", Georgia, serif';
const serif = '"Noto Serif SC", serif';
const hand = '"Ma Shan Zheng", cursive';
const number = new Intl.NumberFormat('en-US');
const glyphs = (value) => [...String(value ?? '')];

function palette() {
  const styles = getComputedStyle(document.documentElement);
  return Object.fromEntries(['bg', 'card', 'ink', 'muted', 'wine', 'gold', 'paper', 'letter-ink'].map((name) =>
    [name, styles.getPropertyValue('--' + name).trim()]));
}

async function decode(url, isMedia = true) {
  if (!url || isMedia && !large.test(url)) return null;
  const image = new Image();
  image.src = url;
  try { await image.decode(); return image; } catch { return null; }
}

function text(ctx, value, y, { size = 38, color, family = serif, style = '', weight = 400, x = 540, max = 912, align = 'center' } = {}) {
  const str = String(value ?? '');
  if (!str) return;
  ctx.font = `${style} ${weight} ${size}px ${family}`.trim();
  const actual = ctx.measureText(str).width;
  if (actual > max) ctx.font = `${style} ${weight} ${Math.floor(size * max / actual)}px ${family}`.trim();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function round(ctx, x, y, w, h, r, color) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  if (color) { ctx.fillStyle = color; ctx.fill(); }
}

function cover(ctx, img, x, y, w, h, color, radius = 0, tone = false) {
  ctx.save();
  round(ctx, x, y, w, h, radius, color);
  ctx.clip();
  if (img) {
    const ratio = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * ratio, ih = img.naturalHeight * ratio;
    if (tone && 'filter' in ctx) ctx.filter = 'saturate(.92) contrast(1.04) sepia(.06)';
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    if (tone && 'filter' in ctx) ctx.filter = 'none';
  }
  if (tone) {
    ctx.translate(x, y); ctx.scale(w, h);
    const shade = ctx.createRadialGradient(.5, .4, .25, .5, .4, .78);
    shade.addColorStop(0, 'transparent'); shade.addColorStop(1, 'rgba(20,10,5,.42)');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, 1, 1);
    const warmth = ctx.createRadialGradient(.82, .12, 0, .82, .12, .37);
    warmth.addColorStop(0, 'rgba(255,190,120,.24)'); warmth.addColorStop(1, 'transparent');
    ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = warmth; ctx.fillRect(0, 0, 1, 1);
  }
  ctx.restore();
}

function footer(ctx, colors) {
  text(ctx, 'Our Little World', 1760, { size: 28, color: colors.muted, family: display, style: 'italic' });
  ctx.fillStyle = colors.wine;
  ctx.beginPath(); ctx.arc(540, 1820, 34, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'Us', 1831, { size: 29, color: colors.card, family: display, weight: 700, style: 'italic' });
}

async function days(ctx, colors, { love, copy, now }) {
  const value = dayNumber(love.start, now);
  if (!value) throw new Error('Missing date');
  const names = [love.names?.me, love.names?.her].filter(Boolean).join(' & ');
  const img = await decode(love.hero);
  cover(ctx, img, 0, 0, width, 960, colors.paper, 0, true);
  text(ctx, names, 1094, { size: 74, weight: 900, color: colors.ink });
  const before = template(copy.moments?.summary, { d: '\u0001' }).split('\u0001');
  text(ctx, before[0]?.trim(), 1200, { size: 37, color: colors.wine });
  text(ctx, number.format(value), 1447, { size: 260, family: display, color: colors.wine });
  text(ctx, before[1]?.trim(), 1510, { size: 37, color: colors.wine });
  text(ctx, formatDate(love.start), 1580, { size: 33, style: 'italic', family: display, color: colors.muted });
  text(ctx, copy.share?.daysLine, 1658, { size: 36, color: colors.ink });
}

const photoDate = (photo) => String(photo.taken || photo.ym || '');

function month(value) {
  return String(value || '').slice(0, 7).replace('-', '.');
}

function withDates(cities, photos) {
  return orderedCities(cities.map((city) => ({ ...city, first: city.first || city.date ||
    photos.filter((photo) => photo.city === city.name).map((photo) => photo.ym).filter(Boolean).sort()[0] })));
}

function renderMap(ctx, colors, cities) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawMap(svg, cities, { maskId: 'share-route' });
  ctx.save();
  ctx.translate(74, 275); ctx.scale(2.33, 2.33);
  ctx.fillStyle = colors.paper; ctx.strokeStyle = colors.muted; ctx.lineWidth = .7;
  for (const path of svg.querySelectorAll('path.land')) {
    const shape = new Path2D(path.getAttribute('d'));
    ctx.fill(shape, 'evenodd'); ctx.stroke(shape);
  }
  ctx.strokeRect(344, 228, 51, 65);
  const route = svg.querySelector('.route');
  if (route) {
    ctx.save(); ctx.strokeStyle = colors.wine; ctx.lineWidth = 1; ctx.setLineDash([2, 2]);
    ctx.stroke(new Path2D(route.getAttribute('d'))); ctx.restore();
  }
  for (const mark of svg.querySelectorAll('.city-target')) {
    const dot = mark.querySelector('.dot'), label = mark.querySelector('.map-label');
    if (!dot || !label) continue;
    ctx.beginPath(); ctx.arc(Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy')), 3, 0, 2 * Math.PI);
    ctx.fillStyle = colors.wine; ctx.fill();
    text(ctx, label.textContent, Number(label.getAttribute('y')), {
      x: Number(label.getAttribute('x')), max: 130, size: 11, color: colors.ink,
      align: { start: 'left', middle: 'center', end: 'right' }[label.getAttribute('text-anchor')],
    });
  }
  ctx.restore();
}

function footprints(ctx, colors, { love, copy, photos }) {
  const cities = withDates(love.cities, photos);
  text(ctx, 'Footprints', 206, { size: 116, style: 'italic', family: display, color: colors.ink });
  renderMap(ctx, colors, cities);
  text(ctx, template(copy.home?.cityCount, { n: number.format(cities.length) }), 1060, { size: 48, weight: 600, color: colors.wine });
  const columns = cities.length > 20 ? 3 : cities.length > 10 ? 2 : 1;
  const rows = Math.max(1, Math.ceil(cities.length / columns));
  const lineHeight = Math.min(64, 560 / rows);
  const cell = 902 / columns;
  cities.forEach((city, i) => {
    const x = 89 + cell * Math.floor(i / rows), y = 1142 + lineHeight * (i % rows);
    text(ctx, [city.name, month(city.first)].filter(Boolean).join(' · '), y, {
      x: x + cell / 2, size: Math.min(39, lineHeight * .7), max: cell - 24, color: colors.ink,
    });
  });
}

async function year(ctx, colors, { copy, photos }, value) {
  if (!/^\d{4}$/.test(value)) throw new Error('Invalid year');
  const items = photos.filter((photo) => String(photo.ym).startsWith(value)).sort((a, b) => photoDate(a).localeCompare(photoDate(b)));
  const selected = [...items.filter((photo) => photo.best), ...items.filter((photo) => !photo.best)].slice(0, 9)
    .sort((a, b) => photoDate(a).localeCompare(photoDate(b)));
  const images = await Promise.all(selected.map((photo) => decode(photo.l)));
  text(ctx, value, 328, { size: 220, family: display, style: 'italic', color: colors.wine });
  for (let i = 0; i < 9; i++) cover(ctx, images[i], 73 + i % 3 * 315, 450 + Math.floor(i / 3) * 315, 304, 304, colors.paper, 12);
  text(ctx, [...new Set(items.map((item) => item.city).filter(Boolean))].join(' · '), 1510, { size: 44, weight: 600, color: colors.ink });
  text(ctx, template(copy.album?.count, { n: number.format(items.length) }), 1580, { size: 36, color: colors.muted });
}

async function paper(ctx, colors) {
  const css = getComputedStyle(document.documentElement).getPropertyValue('--paper-fiber').trim();
  const url = css.startsWith('url("data:image/svg+xml,') && css.endsWith('")') ? css.slice(5, -2) : '';
  const fiber = await decode(url, false);
  if (fiber) {
    ctx.fillStyle = ctx.createPattern(fiber, 'repeat') ?? colors.paper;
    ctx.fillRect(0, 0, width, height);
  }
}

async function quote(ctx, colors, data) {
  const chars = glyphs(data.text?.trim());
  if (chars.length < 4 || chars.length > 60) throw new Error('Invalid selection');
  await paper(ctx, colors);
  const lines = [];
  for (let i = 0; i < chars.length; i += 12) lines.push(chars.slice(i, i + 12).join(''));
  const size = Math.round(96 - 40 * (chars.length - 4) / 56);
  const lead = size * 1.54, y = 935 - (lines.length - 1) * lead / 2;
  lines.forEach((line, i) => text(ctx, line, y + i * lead, { size, family: hand, color: colors['letter-ink'] }));
  text(ctx, data.from, 1390, { x: 920, align: 'right', size: 46, family: hand, color: colors['letter-ink'] });
  text(ctx, formatDate(data.date), 1450, { x: 920, align: 'right', size: 32, family: display, style: 'italic', color: colors.muted });
}

async function fontsFor(type, context, data) {
  const { copy, love, photos } = context;
  const samples = {
    days: [love.names?.me, love.names?.her, copy.share?.daysLine, copy.moments?.summary],
    map: [...love.cities.map((city) => city.name), copy.home?.cityCount],
    year: [...photos.filter((photo) => String(photo.ym).startsWith(data.year)).map((photo) => photo.city), copy.album?.count],
    quote: [data.text, data.from],
  };
  const value = [...new Set(glyphs(samples[type].filter(Boolean).join('')))].join('');
  const requests = [
    ['400 260px ' + display, '0123456789,'],
    ['italic 400 28px ' + display, 'Our Little World Footprints'],
    ['italic 700 29px ' + display, 'Us'],
    ['400 36px ' + serif, value],
    ['600 44px ' + serif, value],
  ];
  if (type === 'quote') requests.push(['400 96px ' + hand, value]);
  if (type === 'days') requests.push(['900 74px ' + serif, value]);
  await Promise.allSettled(requests.map(([font, sample]) => document.fonts.load(font, sample || 'Us')));
}

export async function makeShare(type, context, data) {
  const styles = palette(), canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas unavailable');
  await fontsFor(type, context, data);
  ctx.fillStyle = type === 'quote' ? styles.paper : styles.bg;
  ctx.fillRect(0, 0, width, height);
  if (type === 'days') await days(ctx, styles, context);
  if (type === 'map') footprints(ctx, styles, context);
  if (type === 'year') await year(ctx, styles, context, data.year);
  if (type === 'quote') await quote(ctx, styles, data);
  footer(ctx, styles);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'));
}
