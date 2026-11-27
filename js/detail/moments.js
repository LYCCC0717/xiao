// R-41、R-61、R-79 接下来与纪念日时间线
import { make, template } from '../lib/dom.js';
import { dateAtDay, dateKey, dayNumber, formatDate, parseDate } from '../lib/dates.js';
import { eventText, upcoming } from '../lib/moments.js';
import { mediaPhoto, openPhotos, photoFrame } from './photos.js';

const formatted = (number) => number?.toLocaleString('en-US') ?? '';

function upcomingCards(love, copy, now) {
  const section = make('section', null, 'moments-upcoming');
  section.append(make('h2', copy.moments?.upcoming));
  const cards = make('div', null, 'moments-countdowns');
  for (const event of upcoming(love, now, 3)) {
    const { name } = eventText(love, event);
    const card = make('article', null, 'moment-countdown' + (event.full ? ' moment-full' : ''));
    card.dataset.entrance = '';
    const date = [formatDate(event.date),
      template(copy.home?.weekday, { w: copy.home?.week?.[event.date.getDay()] })].filter(Boolean).join(' · ');
    card.append(make('b', event.remaining === 0 ? copy.home?.nextToday : formatted(event.remaining)),
      make('h3', name), make('time', date));
    if (event.type === 'qixi' && copy.moments?.lunarNote) card.append(make('small', copy.moments.lunarNote));
    cards.append(card);
  }
  section.append(cards);
  return section;
}

function milestones(start, total) {
  const count = Math.floor((total ?? 0) / 100);
  if (!count) return [];
  const marks = [];
  if (count <= 20) {
    for (let i = 1; i <= count; i++) marks.push(i * 100);
  } else {
    for (let i = 5; i <= count; i += 5) marks.push(i * 100);
    marks.push(...Array.from({ length: 3 }, (_, i) => (count - i) * 100));
  }
  return [...new Set(marks)].map((number) => ({ number, date: dateKey(dateAtDay(start, number)) }));
}

function timeline(love, photos, copy, total) {
  const list = make('ol', null, 'moment-timeline');
  const events = [...love.events, ...milestones(love.start, total)]
    .filter((event) => parseDate(event.date)).sort((a, b) => a.date.localeCompare(b.date));
  const gallery = events.filter((event) => mediaPhoto.test(event.photo || '')).map((event) =>
    photos.find((photo) => photo.l === event.photo || photo.s === event.photo) ??
    { s: event.photo, l: event.photo, w: 400, h: 300, taken: event.date, city: event.place });
  let index = 0, photoIndex = 0;
  for (const event of events) {
    if (event.number) {
      list.append(make('li', template(copy.moments?.dayMark, { d: formatted(event.number), date: formatDate(event.date) }), 'moment-mark'));
      continue;
    }
    const entry = make('li', null, 'moment-entry' + (index++ % 2 ? ' moment-right' : '') + (event.key ? ' moment-key' : ''));
    const body = make('article', null, 'moment-story');
    body.dataset.entrance = '';
    body.append(make('time', formatDate(event.date)), make('h2', event.title));
    if (event.place) body.append(make('p', event.place, 'moment-location'));
    if (mediaPhoto.test(event.photo || '')) {
      const i = photoIndex++;
      body.append(photoFrame(gallery[i], copy, { open: (trigger) => openPhotos(gallery, i, copy, trigger) }));
    }
    if (event.story) body.append(make('p', event.story, 'moment-text'));
    entry.append(body);
    list.append(entry);
  }
  return list;
}

export function renderMoments({ love, photos, copy, now, labels, content }) {
  const total = dayNumber(love.start, now);
  labels.summary = total === null ? '' : template(copy.moments?.summary, { d: formatted(total) });
  content.append(upcomingCards(love, copy, now));
  const list = timeline(love, photos, copy, total);
  if (list.children.length) content.append(list);
  const share = make('button', copy.moments?.makeImage, 'detail-action moment-share');
  share.type = 'button';
  share.hidden = !share.textContent || total === null;
  share.addEventListener('click', () => share.dispatchEvent(new CustomEvent('site-share', { bubbles: true, detail: { type: 'days' } })));
  content.append(share);
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { list.classList.add('moment-line-visible'); observer.disconnect(); }
  });
  if (list.children.length) observer.observe(list);
  return { cleanup() { observer.disconnect(); } };
}
