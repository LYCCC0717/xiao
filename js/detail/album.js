// R-41、R-47、R-48、R-75 相册视图与年份导航
import { make, template } from '../lib/dom.js';
import { tiltCard } from '../home/motion.js';
import { mediaPhoto, openPhotos, photoFrame } from './photos.js';

const views = ['time', 'city', 'best'];
const yearOf = (item) => String(item.ym || '').slice(0, 4);
const sortDate = (a, b) => String(a.taken || a.ym || '').localeCompare(String(b.taken || b.ym || ''));
const stamp = (item) => [String(item.ym || '').replace('-', '.'), item.city].filter(Boolean).join(' · ');

function readMode() {
  try { return localStorage.getItem('lb.albumView'); } catch { return null; }
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

function albumLink(text, href, cls = 'detail-action') {
  const link = make('a', text, cls);
  link.href = href;
  return link;
}

function viewTabs(view, words) {
  const tabs = make('nav', null, 'album-tabs');
  for (const name of views) {
    const item = albumLink(words.views?.[name], '#/album?view=' + name, 'album-tab');
    if (name === view) item.setAttribute('aria-current', 'page');
    tabs.append(item);
  }
  return tabs;
}

function imageTile(item, photos, copy, cls = '') {
  const index = photos.indexOf(item);
  return photoFrame(item, copy, {
    className: cls,
    open: (trigger) => openPhotos(photos, index, copy, trigger),
  });
}

function cityCovers(frame, photos, copy) {
  const groups = groupBy([...photos].sort(sortDate), (item) => item.city);
  const grid = make('div', null, 'album-cities');
  for (const [city, items] of groups) {
    if (!city) continue;
    const link = albumLink('', '#/album?view=city&city=' + encodeURIComponent(items[0].cityId || ''), 'city-cover');
    const image = photoFrame(items.find((item) => item.best) || items[0], copy);
    const label = make('div', null, 'city-cover-label');
    const from = String(items[0].ym || '').replace('-', '.');
    const to = String(items.at(-1).ym || '').replace('-', '.');
    label.append(make('h2', city), make('p', template(copy.album?.cityMeta, { n: items.length, from, to })));
    link.append(image, label);
    tiltCard(link);
    grid.append(link);
  }
  frame.append(grid);
}

function bestView(frame, photos, copy) {
  const grid = make('div', null, 'album-best');
  for (const item of photos) {
    const entry = make('figure');
    const image = imageTile(item, photos, copy);
    if (item.w > 0 && item.h > 0) image.style.aspectRatio = item.w + '/' + item.h;
    const caption = make('figcaption');
    if (item.caption) caption.append(make('p', item.caption));
    caption.append(make('time', stamp(item)));
    entry.append(image, caption);
    grid.append(entry);
  }
  frame.append(grid);
}

function yearNav(years, jump) {
  const nav = make('nav', null, 'album-years');
  for (const year of years) {
    const button = make('button', year);
    button.type = 'button';
    button.dataset.year = year;
    button.addEventListener('click', () => jump(year));
    nav.append(button);
  }
  return nav;
}

function timeView(frame, photos, copy, route) {
  const groups = [...groupBy(photos, (item) => [item.ym, item.city].join('/')).values()];
  const years = [...new Set(photos.map(yearOf))].filter(Boolean);
  const marker = make('div', null, 'album-sentinel');
  const first = new Map(), months = new Map();
  const seen = new Set();
  let cursor = 0, segment = 0, index = 0, activeGrid;
  function makeSegment(items) {
    const sample = items[0], ym = String(sample.ym || ''), year = yearOf(sample);
    const season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][Number(ym.slice(5, 7)) - 1];
    const block = make('section', null, 'album-segment');
    const head = make('header');
    const title = make('h2');
    title.append(make('time', ym.replace('-', '.')), make('span', [copy.album?.seasons?.[season], sample.city].filter(Boolean).join(' · ')));
    head.append(title, make('p', template(copy.album?.count, { n: items.length })));
    if (year && !seen.has(year)) {
      seen.add(year);
      first.set(year, block);
      const share = make('button', copy.album?.makeYearImage, 'detail-action album-share');
      share.hidden = !share.textContent;
      share.addEventListener('click', () => share.dispatchEvent(new CustomEvent('site-share', { bubbles: true, detail: { type: 'year', year } })));
      head.append(share);
    }
    if (!months.has(ym)) months.set(ym, block);
    const grid = make('div', null, 'album-grid');
    block.append(head, grid);
    marker.before(block);
    return grid;
  }
  function addBatch() {
    const stop = Math.min(photos.length, cursor + 40);
    while (cursor < stop) {
      const items = groups[segment];
      if (index === 0) activeGrid = makeSegment(items);
      const item = items[index++];
      activeGrid.append(imageTile(item, photos, copy, item.best ? 'album-featured' : ''));
      if (index === items.length) { segment++; index = 0; }
      cursor++;
    }
    marker.hidden = cursor === photos.length;
  }
  const nav = yearNav(years, (year) => {
    while (!first.has(year) && cursor < photos.length) addBatch();
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    first.get(year)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  });
  const updateYear = () => {
    const current = [...first].reverse().find(([, section]) => section.getBoundingClientRect().top <= 140)?.[0] ?? years[0];
    for (const button of nav.children) {
      if (button.dataset.year === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    nav.classList.toggle('years-scrolled', scrollY > 600);
  };
  frame.append(marker, nav);
  addBatch();
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.unobserve(marker);
    addBatch();
    if (!marker.hidden) observer.observe(marker);
    updateYear();
  }, { rootMargin: '0px 0px 1200px' });
  return {
    cleanup() { observer.disconnect(); removeEventListener('scroll', updateYear); },
    mounted() {
      observer.observe(marker);
      addEventListener('scroll', updateYear, { passive: true });
      const requested = route.query.get('month');
      if (requested) {
        while (!months.has(requested) && cursor < photos.length) addBatch();
        requestAnimationFrame(() => months.get(requested)?.scrollIntoView());
      }
      updateYear();
    },
  };
}

export function renderAlbum({ photos, copy, route, labels, content }) {
  const words = copy.album ?? {};
  const items = photos.filter((item) => mediaPhoto.test(item.s || ''));
  const requested = route.query.get('view') || readMode();
  const view = views.includes(requested) ? requested : 'time';
  const city = view === 'city' ? route.query.get('city') : null;
  try { localStorage.setItem('lb.albumView', view); } catch { /* 存储不可用时只使用当前链接。 */ }
  if (route.query.get('view') !== view) {
    route.query.set('view', view);
    history.replaceState(null, '', '#/album?' + route.query);
  }
  const counts = { n: items.length, c: new Set(items.map((item) => item.city).filter(Boolean)).size, y: new Set(items.map(yearOf).filter(Boolean)).size };
  labels.summary = template(words.summary, counts);
  if (city) {
    const photosInCity = items.filter((item) => item.cityId === city).sort(sortDate);
    labels.name = photosInCity[0]?.city || words.title;
    labels.summary = '';
    content.append(albumLink(words.backToCities ? '← ' + words.backToCities : '', '#/album?view=city'));
    const grid = make('div', null, 'album-grid album-city-photos');
    grid.append(...photosInCity.map((item) => imageTile(item, photosInCity, copy, item.best ? 'album-featured' : '')));
    content.append(photosInCity.length ? grid : make('p', words.empty, 'detail-empty'));
    return;
  }
  content.append(viewTabs(view, words));
  const frame = make('div', null, 'album-pane');
  content.append(frame);
  if (!items.length) frame.append(make('p', words.empty, 'detail-empty'));
  else if (view === 'city') cityCovers(frame, items, copy);
  else if (view === 'best') {
    const selected = items.filter((item) => item.best).sort(sortDate);
    if (selected.length) bestView(frame, selected, copy);
    else frame.append(make('p', words.bestEmpty, 'detail-empty'));
  } else {
    const byFolder = [...items].sort((a, b) => String(a.ym).localeCompare(String(b.ym)) || String(a.city).localeCompare(String(b.city)) || sortDate(a, b));
    return timeView(frame, byFolder, copy, route);
  }
}
