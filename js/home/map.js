// R-41、R-45、R-60、R-76 首页地图投影、标记与路线
import { byId as $, esc } from '../lib/dom.js';
import { cityHash, drawMap, orderedCities } from '../maps/draw.js';
// 足迹地图：简化的中国轮廓（经纬度），只做示意
const CHINA = [
  [122.3,53.5],[125.5,53.0],[127.5,49.8],[130.6,48.9],[134.7,48.3],[133.1,45.1],[131.0,44.9],[131.3,43.0],
  [130.6,42.4],[128.0,41.4],[124.3,39.9],[122.2,40.5],[121.2,39.5],[121.6,38.9],[121.0,39.6],[119.6,39.9],
  [118.0,39.2],[117.7,38.4],[118.9,37.4],[120.7,37.8],[122.6,37.4],[120.3,36.0],[119.2,34.9],[120.3,34.3],
  [121.0,32.1],[121.9,30.9],[121.9,29.8],[121.4,28.2],[120.2,27.0],[119.6,25.6],[118.1,24.4],[116.5,23.0],
  [114.3,22.5],[113.0,22.0],[111.0,21.5],[110.3,20.3],[109.6,21.6],[108.0,21.5],[106.7,22.0],[105.5,23.2],
  [103.0,22.6],[101.7,21.2],[100.1,21.6],[98.8,24.0],[97.6,23.9],[98.7,27.5],[97.4,28.3],[96.0,29.3],
  [94.0,27.7],[92.0,27.8],[89.0,28.0],[86.0,27.9],[84.0,28.6],[81.2,30.0],[79.5,32.5],[78.4,34.6],
  [77.8,35.5],[75.0,37.0],[73.6,39.5],[75.5,40.6],[80.0,42.1],[80.3,44.9],[82.6,45.2],[83.0,47.2],
  [85.7,47.0],[87.3,49.1],[88.8,48.1],[90.5,45.3],[95.4,44.3],[96.4,42.7],[101.8,42.5],[105.0,41.6],
  [110.4,42.7],[111.8,43.7],[115.6,45.5],[117.4,46.6],[119.9,46.7],[118.0,48.0],[117.4,49.6],[119.7,50.3],
  [121.4,52.9],
];
const HAINAN = [[108.6,19.2],[109.6,18.2],[111.0,19.6],[110.6,20.1],[109.3,20.0]];
const TAIWAN = [[120.1,23.0],[120.8,21.9],[121.9,24.6],[121.5,25.3],[120.7,24.6]];
const COS = Math.cos(35 * Math.PI / 180);
const K = 380 / ((135.2 - 73.3) * COS);
const proj = ([lon, lat]) => [10 + (lon - 73.3) * COS * K, 16 + (53.6 - lat) * K];
const poly = (pts) => `<path class="land" d="M${pts.map((p) => proj(p).map((v) => v.toFixed(1)).join(',')).join('L')}Z"/>`;
export function renderMap(cities, baseline) {
if (!baseline) {
  const svg = $('mapSvg');
  svg.removeAttribute('aria-hidden');
  const targets = drawMap(svg, cities, { interactive: true, maskId: 'home-route-reveal' });
  animateMap(svg);
  $('cityList').innerHTML = orderedCities(cities).map((city) => `<li><a href="${esc(cityHash(city))}"><div><b>${esc(city.name)}</b><small>${esc(city.first || city.date)}</small></div></a></li>`).join('');
  return targets.resize;
}
const pts = cities.map((c) => proj([c.lon, c.lat]));
let routes = '';
let journey = '';
for (let i = 1; i < pts.length; i++) {
  const [x1, y1] = pts[i - 1];
  const [x2, y2] = pts[i];
  let nx = y1 - y2, ny = x2 - x1;
  if (ny > 0) { nx = -nx; ny = -ny; } // 让弧线朝上鼓
  const start = `M${x1.toFixed(1)},${y1.toFixed(1)}`;
  const curve = ` Q${((x1 + x2) / 2 + nx * .3).toFixed(1)},${((y1 + y2) / 2 + ny * .3).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  routes += `<path class="route" d="${start + curve}"/>`;
  journey += (i === 1 ? start : '') + curve;
}
if (!baseline && journey) routes = `<defs><mask id="home-route-reveal"><path class="route-segment" pathLength="1" d="${journey}"/></mask></defs><path mask="url(#home-route-reveal)" class="route" d="${journey}"/>`;
const marks = cities.map((c, i) => {
  const [x, y] = pts[i];
  const pos = (['left', 'right', 'top', 'bottom'].includes(c.label) ? c.label : '') || (x > 330 ? 'left' : 'right');
  const tx = { left: x - 13, right: x + 13, top: x, bottom: x }[pos];
  const ty = { left: y + 4, right: y + 4, top: y - 15, bottom: y + 24 }[pos];
  const anchor = { left: 'end', right: 'start', top: 'middle', bottom: 'middle' }[pos];
  const halo = `<circle class="halo" cx="${x}" cy="${y}" r="11"/>`;
  const dot = `<circle class="dot" cx="${x}" cy="${y}" r="5"/><text x="${tx}" y="${ty}" text-anchor="${anchor}">${esc(c.name)}</text>`;
  return halo + dot;
}).join('');
const map = $('mapSvg');
map.innerHTML = poly(CHINA) + poly(HAINAN) + poly(TAIWAN) + routes + marks;
$('cityCount').textContent = cities.length;
$('cityList').innerHTML = cities.map((c) => {
  const src = typeof c.photo === 'string' && /^(?:\.\/)?(?:\/baseline-media\/|media\/p\/)[\w/-]+(?:\.[a-z]+)?$/iu.test(c.photo) ? c.photo : '';
  const image = src ? `<img width="42" height="42" src="${esc(src)}" alt="" loading="lazy">` : '';
  const info = `<div><b>${esc(c.name)}</b><small>${esc(c.date)}</small></div>`;
  return `<li>${image + info}</li>`;
}).join('');
}

export function animateMap(map) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const segment = map.querySelector('.route-segment');
  let intersecting = false, drawing, complete = false;
  map.classList.add('map-motion');
  map.classList.remove('is-drawn', 'is-visible');
  function sync() {
    const visible = intersecting && !document.hidden;
    map.classList.toggle('is-visible', visible);
    if (!segment || complete) return;
    if (reduced.matches) {
      drawing?.cancel();
      segment.style.strokeDashoffset = '0';
      complete = true;
      map.classList.add('is-drawn');
    } else if (visible && !drawing) {
      const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-in-out').trim();
      drawing = segment.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, easing, fill: 'forwards' });
      drawing.finished.then(() => { complete = true; map.classList.add('is-drawn'); }, () => {});
    } else if (drawing) {
      if (visible) drawing.play();
      else drawing.pause();
    }
  }
  const observer = new IntersectionObserver(([entry]) => { intersecting = entry.isIntersecting; sync(); });
  observer.observe(map);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
  return () => {
    observer.disconnect();
    drawing?.cancel();
    document.removeEventListener('visibilitychange', sync);
    reduced.removeEventListener('change', sync);
  };
}
