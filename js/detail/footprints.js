// R-34、R-41、R-45、R-76 足迹视图和城市详情
import { make, template } from '../lib/dom.js';
import { animateMap } from '../home/map.js';
import { cityHash, cityName, drawMap, isChina, orderedCities } from '../maps/draw.js';
import { openPhotos, photoFrame } from './photos.js';

let worldSelected = false;
let focusCity;
let worldData;
const dateSort = (a, b) => String(a.taken || a.ym).localeCompare(String(b.taken || b.ym));
const month = (date) => String(date ?? '').slice(0, 7).replace('-', '.');

function cityData(city, photos, words) {
  const gallery = photos.filter((item) => cityName(city) === item.city).sort(dateSort);
  const visits = city.visits ?? new Set(gallery.map((item) => item.ym).filter(Boolean)).size;
  const start = month(city.first || city.date || gallery[0]?.ym);
  return {
    gallery, start, visits, cover: gallery.find((item) => item.best) || gallery[0],
    visiting: template(words.visits, { n: visits }), first: start ? template(words.firstVisit, { ym: start }) : '',
  };
}

function cityDetail(city, data, copy) {
  const words = copy.map ?? {};
  const dialog = make('dialog', null, 'foot-city');
  const scroll = make('div', null, 'foot-city-scroll');
  const title = make('h2', cityName(city));
  title.id = 'city-card-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = make('button', '\u00d7', 'foot-city-close');
  close.type = 'button';
  close.setAttribute('aria-label', copy.nav?.close || '');
  const grip = make('div', null, 'foot-city-grip');
  grip.setAttribute('aria-hidden', 'true');
  if (data.cover) scroll.append(photoFrame(data.cover, copy, { className: 'foot-city-cover' }));
  const meta = make('p', [data.first, data.visiting].filter(Boolean).join(' · '), 'foot-city-meta');
  scroll.append(title, meta);
  if (city.story) scroll.append(make('p', city.story, 'foot-city-story'));
  if (data.gallery.length) {
    const reel = make('ul', null, 'foot-city-images');
    for (const [index, item] of data.gallery.slice(0, 12).entries()) {
      const entry = make('li');
      entry.append(photoFrame(item, copy, { open: (trigger) => openPhotos(data.gallery, index, copy, trigger) }));
      reel.append(entry);
    }
    scroll.append(reel);
  }
  const more = make('a', words.seeAll, 'detail-action');
  more.href = '#/album?view=city&city=' + encodeURIComponent(city.id || '');
  more.hidden = !words.seeAll;
  scroll.append(more);
  dialog.append(grip, scroll, close);
  function dismiss() {
    focusCity = cityName(city);
    location.hash = '#/map';
  }
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });
  let y;
  grip.addEventListener('pointerdown', (event) => { y = event.clientY; grip.setPointerCapture(event.pointerId); });
  grip.addEventListener('pointermove', (event) => {
    if (y !== undefined) dialog.style.transform = 'translateY(' + Math.max(0, event.clientY - y) + 'px)';
  });
  grip.addEventListener('pointerup', (event) => {
    if (y !== undefined && event.clientY - y > 80) dismiss();
    y = undefined;
    dialog.style.transform = '';
  });
  grip.addEventListener('pointercancel', () => { dialog.style.transform = ''; y = undefined; });
  return { dialog, mount() {
    dialog.showModal();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const desktop = matchMedia('(min-width: 1100px)').matches;
      const from = desktop ? 'translateX(16px)' : 'translateY(35%)';
      dialog.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  } };
}

export function renderFootprints({ love, photos, copy, route, labels, content }) {
  const words = copy.map ?? {};
  const cities = orderedCities(love.cities);
  const requested = route.query.get('city');
  const city = cities.find((item) => item.id === requested);
  const details = new Map(cities.map((item) => [item, cityData(item, photos, words)]));
  if (city && !isChina(city)) worldSelected = true;
  const hasWorld = cities.some((item) => !isChina(item));
  labels.summary = cities.length ? template(words.summary, { c: cities.length, first: cityName(cities[0]) }) : '';
  const layout = make('div', null, 'foot-layout');
  const map = make('div', null, 'map-wrap foot-map');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const switcher = make('div', null, 'foot-switch');
  const buttons = [make('button', words.china), make('button', words.world)];
  if (hasWorld) {
    buttons.forEach((button, index) => {
      button.type = 'button';
      button.addEventListener('click', () => { worldSelected = Boolean(index); void draw(); });
      switcher.append(button);
    });
    map.append(switcher);
  }
  map.append(svg);
  const side = make('div', null, 'foot-side');
  const rowLinks = new Map();
  if (!cities.length) side.append(make('p', words.empty, 'detail-empty'));
  else {
    const list = make('ul', null, 'foot-cities');
    for (const item of cities) {
      const link = make('a', null, 'foot-row');
      link.href = cityHash(item);
      rowLinks.set(cityName(item), link);
      if (city === item) link.setAttribute('aria-current', 'true');
      const data = details.get(item);
      if (data.cover) link.append(photoFrame(data.cover, copy, { className: 'foot-row-img' }));
      const text = make('span');
      text.append(make('strong', cityName(item)), make('small', [data.start, data.visiting].filter(Boolean).join(' · ')));
      link.append(text);
      const row = make('li');
      row.append(link);
      list.append(row);
    }
    side.append(list);
  }
  const share = make('button', words.makeImage, 'detail-action foot-share');
  share.type = 'button';
  share.hidden = !words.makeImage || !cities.length;
  share.addEventListener('click', () => share.dispatchEvent(new CustomEvent('site-share', { bubbles: true, detail: { type: 'map' } })));
  side.append(share);
  layout.append(map, side);
  content.append(layout);
  const panel = city ? cityDetail(city, details.get(city), copy) : null;
  if (panel) content.append(panel.dialog);
  let stop, version = 0, disposed = false;
  async function draw() {
    const current = ++version;
    const showWorld = hasWorld && worldSelected;
    const aggregate = template(words.chinaGroup, { n: cities.filter(isChina).length });
    let data;
    if (showWorld) {
      worldData ??= import('../maps/world.js');
      try { data = await worldData; } catch { worldData = undefined; }
    }
    if (disposed || version !== current) return;
    stop?.();
    const targets = drawMap(svg, cities, { worldPath: data?.worldPath, aggregate, maskId: 'foot-route-reveal', numbered: true, interactive: true });
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(Boolean(data) === Boolean(index))));
    const group = svg.querySelector('[data-aggregate]');
    group?.addEventListener('click', (event) => { event.preventDefault(); worldSelected = false; void draw(); });
    const stopMotion = animateMap(svg);
    stop = () => { targets.dispose(); stopMotion(); };
  }
  return {
    mounted() {
      void draw();
      if (panel) panel.mount();
      else if (focusCity) {
        rowLinks.get(focusCity)?.focus({ preventScroll: true });
        focusCity = null;
      }
    },
    cleanup() { disposed = true; stop?.(); panel?.dialog.close(); },
  };
}
