// R-37、R-41、R-45、R-60、R-76、R-98 共用投影、路线和城市交互
import { chinaPath, insetPath } from './china.js';
import { esc } from '../lib/dom.js';

const cos = Math.cos(35 * Math.PI / 180);
const scale = 380 / ((135.2 - 73.3) * cos);
const directions = ['right', 'left', 'top', 'bottom'];
const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
export const isChina = (city) => !city?.country || /^(?:\u4e2d\u56fd|China|CN)$/i.test(city.country);
export const cityName = (city) => String(city?.name ?? '');
export const cityHash = (city) => '#/map?city=' + encodeURIComponent(city?.id || '');
export const orderedCities = (cities) => [...cities].filter((city) => cityName(city))
  .sort((a, b) => String(a.first || a.date || '').localeCompare(String(b.first || b.date || '')));

const valid = (city) => Number.isFinite(city?.lon) && Number.isFinite(city?.lat);
const position = (city, world) => {
  if (world) return [clamp(15 + (city.lon + 180) * 370 / 360, 30, 370), clamp(17 + (90 - city.lat) * 236 / 180, 30, 240)];
  return [clamp(10 + (city.lon - 73.3) * cos * scale, 24, 376), clamp(16 + (53.6 - city.lat) * scale, 24, 276)];
};
const rounded = (a) => a.map((n) => n.toFixed(1)).join(',');

function curve(points) {
  if (points.length < 2) return '';
  let d = 'M' + rounded(points[0]);
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    const lift = Math.min(32, Math.hypot(x2 - x1, y2 - y1) * .22);
    d += 'Q' + rounded([(x1 + x2) / 2, Math.max(12, (y1 + y2) / 2 - lift)]) + ' ' + rounded(points[i]);
  }
  return d;
}

function labelFor(name, x, y, preferred, occupied, points, height) {
  const ascii = (name.match(/[\x00-\x7f]/g) || []).length;
  const width = Math.min(180, (name.length - ascii) * 13 + ascii * 7), h = 15;
  const styles = {
    left: [x - 13, y + 4, 'end', x - 13 - width],
    right: [x + 13, y + 4, 'start', x + 13],
    top: [x, y - 15, 'middle', x - width / 2],
    bottom: [x, y + 23, 'middle', x - width / 2],
  };
  const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const candidates = directions.map((direction) => {
    const [tx, ty, anchor, left] = styles[direction];
    const box = [left, ty - 11, left + width, ty - 11 + h];
    const outside = box[0] < 5 || box[2] > 395 || box[1] < 2 || box[3] > height - 4;
    const nearby = points.filter(([px, py]) => (px !== x || py !== y) && overlap(box, [px - 7, py - 7, px + 7, py + 7])).length;
    const score = Number(outside) * 20 + occupied.filter((other) => overlap(box, other)).length * 10 + nearby * 4;
    return { tx, ty, anchor, box, score, direction };
  });
  const option = candidates.find((item) => item.direction === preferred) ??
    candidates.sort((a, b) => a.score - b.score)[0];
  occupied.push(option.box);
  return option;
}

function cityTargets(svg, points, height) {
  const marks = [...svg.querySelectorAll('.city-target')];
  const targets = marks.map((mark) => mark.querySelector('.map-hit'));
  const resize = () => {
    if (!svg.clientWidth || !svg.clientHeight) return;
    const matrix = svg.getScreenCTM();
    const ratio = matrix && Math.hypot(matrix.a, matrix.b);
    if (!ratio) return;
    const size = Math.min(height, 44.1 / ratio);
    targets.forEach((target, index) => {
      const [x, y] = points[index];
      target.setAttribute('x', clamp(x - size / 2, 0, 400 - size));
      target.setAttribute('y', clamp(y - size / 2, 0, height - size));
      target.setAttribute('width', size);
      target.setAttribute('height', size);
    });
  };
  const observer = new ResizeObserver(resize);
  observer.observe(svg);
  resize();
  const choose = (event) => {
    if (!event.target.matches?.('.map-hit') || !event.detail || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    let closest = targets.indexOf(event.target), distance = Infinity;
    for (const [index, target] of targets.entries()) {
      if (!target.isPointInFill(point)) continue;
      const [x, y] = points[index];
      const candidate = Math.hypot(point.x - x, point.y - y);
      if (candidate < distance) { closest = index; distance = candidate; }
    }
    if (targets[closest] === event.target || !marks[closest]) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    marks[closest].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  };
  svg.addEventListener('click', choose, true);
  return {
    resize,
    dispose() {
      observer.disconnect();
      svg.removeEventListener('click', choose, true);
    },
  };
}

export function drawMap(svg, cities, { worldPath, maskId, aggregate, numbered = false, interactive = false } = {}) {
  const world = Boolean(worldPath);
  const all = orderedCities(cities);
  const domestic = all.filter(isChina);
  const data = world ? all.filter((city) => !isChina(city) && valid(city)) : domestic.filter(valid);
  if (world && domestic.length && aggregate) {
    data.unshift({ name: aggregate, lat: 35, lon: 104, aggregate: true });
  }
  const height = world ? 267 : 300;
  svg.setAttribute('viewBox', '0 0 400 ' + height);
  const points = data.map((city) => position(city, world));
  const occupied = [];
  const d = curve(points);
  const route = d ? `<defs><mask id="${maskId}"><path class="route-segment" pathLength="1" d="${d}"/></mask></defs><path mask="url(#${maskId})" class="route" d="${d}"/>` : '';
  const land = world ? `<path class="land" d="${worldPath}"/>` :
    `<path class="land" d="${chinaPath}"/><g class="map-inset"><rect x="344" y="228" width="51" height="65" rx="3"/><path class="land" d="${insetPath}"/></g>`;
  const marks = data.map((city, index) => {
    const [x, y] = points[index];
    const name = cityName(city);
    const { tx, ty, anchor } = labelFor(name, x, y, city.label, occupied, points, height);
    const href = city.aggregate ? '#/map' : cityHash(city);
    const order = numbered && !city.aggregate ? `<text class="map-index" x="${x}" y="${y + 2.8}" text-anchor="middle">${all.indexOf(city) + 1}</text>` : '';
    return `<circle class="halo" cx="${x}" cy="${y}" r="11" style="animation-delay:${index * 400}ms"/>
      <a class="city-target" href="${esc(href)}" aria-label="${esc(name)}" ${city.aggregate ? 'data-aggregate=""' : ''}>
        ${interactive ? '<rect class="map-hit"/>' : ''}<circle class="dot" cx="${x}" cy="${y}" r="${numbered ? 7 : 5}"/>
        ${order}<text class="map-label" x="${tx}" y="${ty}" text-anchor="${anchor}">${esc(name)}</text>
      </a>`;
  }).join('');
  svg.innerHTML = land + route + marks;
  return interactive ? cityTargets(svg, points, height) : undefined;
}
