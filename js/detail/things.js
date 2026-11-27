// R-64、R-77 每日小事、按年归档和愿望清单
import { make, template } from '../lib/dom.js';
import { formatDate } from '../lib/dates.js';
import { dailyIndex, onThisDay } from '../lib/daily.js';

const validPhoto = /^media\/p\/[a-f0-9]{16}-[sl]\.webp$/;
const dateOf = (item) => String(item?.date ?? '');
const titleDate = (date) => formatDate(date) || date.replaceAll('-', '.');

function thingCard(item, words, featured = false) {
  const card = make('article', null, 'detail-thing' + (featured ? ' detail-thing-today' : ''));
  card.dataset.entrance = '';
  if (validPhoto.test(item.photo ?? '')) {
    const frame = make('div', null, 'photo-grain');
    const image = make('img');
    image.src = item.photo;
    image.alt = '';
    image.loading = 'lazy';
    image.width = 400;
    image.height = 300;
    frame.append(image);
    image.addEventListener('error', () => image.replaceWith(make('p', words.imgError, 'detail-empty')), { once: true });
    card.append(frame);
  } else if (featured) {
    const quote = make('div', null, 'thing-quote');
    quote.setAttribute('aria-hidden', 'true');
    card.append(quote);
  }
  const text = make('div', null, 'thing-detail-body');
  const time = make('time', titleDate(dateOf(item)));
  time.hidden = !time.textContent;
  text.append(time, make('p', item.text));
  card.append(text);
  return card;
}

function wishesList(wishes, words) {
  const section = make('section', null, 'detail-wishes');
  section.id = 'wishes';
  section.append(make('h2', words.wishesTitle));
  if (!wishes.length) {
    section.append(make('p', words.wishesEmpty, 'detail-empty'));
    return section;
  }
  const done = wishes.filter((item) => item.done).length;
  const progress = make('progress');
  progress.max = wishes.length;
  progress.value = done;
  progress.setAttribute('aria-label', words.wishesTitle ?? '');
  const items = make('ul');
  for (const wish of [...wishes].sort((a, b) => Boolean(a.done) - Boolean(b.done))) {
    const row = make('li', null, wish.done ? 'done' : '');
    const marker = make('span', wish.done ? '\u2713' : '', 'wish-state');
    marker.setAttribute('aria-hidden', 'true');
    const date = wish.done && wish.doneDate ? template(words.doneOn, { date: titleDate(wish.doneDate) }) : '';
    row.append(marker, make('span', wish.text), make('small', date));
    items.append(row);
  }
  section.append(progress, items);
  return section;
}

export function renderThings({ love, copy, photos, now, route, labels, content }) {
  const words = copy.things ?? {};
  const ordered = [...love.things].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  labels.summary = template(words.summary, { n: ordered.length, w: love.wishes.length });
  const memory = onThisDay(photos, now);
  const today = memory ? {
    photo: memory.photo.s, date: memory.photo.taken?.slice(0, 10),
    text: template(copy.home?.onThisDay, { n: memory.years, city: memory.photo.city }),
  } : ordered[dailyIndex(now, ordered.length)];
  if (today) {
    const feature = make('section', null, 'things-today');
    feature.append(make('h2', words.today), thingCard(today, copy.common ?? {}, true));
    content.append(feature);
  }
  const groups = new Map();
  for (const item of ordered.reverse()) {
    const year = dateOf(item).slice(0, 4);
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(item);
  }
  for (const [year, items] of groups) {
    const section = make('section', null, 'things-year');
    const grid = make('div', null, 'things-grid');
    grid.append(...items.map((item) => thingCard(item, copy.common ?? {})));
    if (year) section.append(make('h2', year));
    section.append(grid);
    content.append(section);
  }
  if (!ordered.length) content.append(make('p', words.empty, 'detail-empty'));
  const wishes = wishesList(love.wishes, words);
  content.append(wishes);
  return { mounted() {
    if (route.query.get('section') === 'wishes') requestAnimationFrame(() => wishes.scrollIntoView());
  } };
}
