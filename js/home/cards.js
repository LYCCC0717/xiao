// R-60、R-61 首页纪念日、日期和卡片内容
import { byId, esc, make, photo, template, txt } from '../lib/dom.js';
import { dateKey, dayNumber, daysBetween, formatDate, parseDate, splitCalendar } from '../lib/dates.js';
import { eventText, markOn, upcoming } from '../lib/moments.js';
import { dailyIndex, onThisDay } from '../lib/daily.js';

const number = (n) => n?.toLocaleString('en-US') ?? '';
const monthName = (date) => new Intl.DateTimeFormat('en', { month: 'long' }).format(date);
const safePhoto = (p) => typeof p === 'string' && /^(?:\.\/)?(?:\/baseline-media\/|media\/p\/|media\/a\/)[\w./-]+$/u.test(p) ? p : '';
const dateDisplay = (d) => formatDate(d) || d?.replaceAll?.('-', '.') || '';
const weekday = (date, labels) => date ? template(labels.weekday, { w: labels.week?.[date.getDay()] }) : '';
const put = (id, markup) => { byId(id).innerHTML = markup; };

export function renderDateCards(love, labels, now, baseline) {
  const start = parseDate(love.start);
  const numberOfDays = dayNumber(love.start, now);
  const count = baseline && numberOfDays != null ? numberOfDays - 1 : numberOfDays;
  put('today', `${esc(formatDate(now))}<br>${esc(weekday(now, labels))}`);
  const { me, her } = love.names;
  put('names', [me, her].filter(Boolean).map(esc).join('<em>&amp;</em>'));
  txt('vow', love.vow);
  txt('stampText', start ? ` ${[me, her, 'FOREVER', start.getFullYear()].filter(Boolean).join(' · ')} · `.toUpperCase() : '');
  put('since', start ? `Since ${monthName(start)} ${start.getDate()}, ${start.getFullYear()}${love.startNote ? `<b>${esc(love.startNote)}</b>` : ''}` : '');
  photo('heroImg', safePhoto(love.hero));
  txt('days', number(count));
  put('break', (splitCalendar(start, now) ?? []).map((value, i) => `<li><b>${value}</b>${esc(labels.yearMonthDay?.[i])}</li>`).join(''));
  const nextMilestone = count == null ? null : (Math.floor(count / 500) + 1) * 500;
  put('milestone', nextMilestone == null ? '' : esc(labels.milestone).replace('{x}', `<b>${nextMilestone - count}</b>`).replace('{y}', number(nextMilestone)));
  const recurring = love.events.filter((e) => e?.repeat && parseDate(e.date));
  const nearest = baseline ? recurring.map((event) => {
    const date = parseDate(event.date);
    const when = new Date(now.getFullYear(), date.getMonth(), date.getDate());
    if (when < now) when.setFullYear(when.getFullYear() + 1);
    return { when, days: daysBetween(now, when), title: template(event.label || event.title, { n: when.getFullYear() - date.getFullYear() }) };
  }).sort((a, b) => a.days - b.days)[0] : upcoming(love, now, 1).map((event) => ({
    when: event.date, days: event.remaining, title: eventText(love, event).name,
  }))[0];
  txt('nextDays', nearest?.days === 0 ? labels.nextToday : nearest?.days);
  byId('nextUnit').hidden = !nearest?.days;
  txt('nextLabel', nearest?.title);
  txt('nextDate', nearest ? [formatDate(nearest.when), weekday(nearest.when, labels)].filter(Boolean).join(' · ') : '');
  byId('yearBar').style.width = nearest ? `${Math.max(0, 1 - nearest.days / 365) * 100}%` : '0%';

  const { date, place, note, photo: src, count: oldCount } = love.lastDate;
  const dates = new Set(love.dates.filter((d) => parseDate(d)));
  const appointments = baseline ? oldCount : [...dates].filter((d) => d <= date).length;
  photo('lastImg', safePhoto(src));
  txt('lastMeta', date ? template(labels.lastDateMeta, { date: dateDisplay(date), n: appointments }) : '');
  txt('lastPlace', place);
  txt('lastNote', note);

  const year = now.getFullYear(), month = now.getMonth();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: 7 }, (_, i) => make('span', labels.week?.[(i + 1) % 7], 'w'));
  const trailing = (7 - (lead + daysInMonth) % 7) % 7;
  let countVisits = 0;
  for (let i = 1 - lead; i <= daysInMonth + trailing; i++) {
    const d = new Date(year, month, i);
    const key = dateKey(d);
    const classes = [];
    if (i < 1 || i > daysInMonth) classes.push('o');
    else {
      if (dates.has(key)) { classes.push('d'); countVisits++; }
      if (baseline ? recurring.some((e) => e.date.slice(5) === key.slice(5)) : markOn(love, d)) classes.push('a');
      if (i === now.getDate()) classes.push('t');
    }
    cells.push(make('span', d.getDate(), classes.join(' ')));
  }
  byId('cal').replaceChildren(...cells);
  put('calMonth', `${monthName(now)}<span>${esc(template(labels.sinceMonth, { n: month + 1 }))}</span>`);
  txt('calCount', template(labels.calCount, { n: countVisits }));
  if (!baseline) {
    const event = markOn(love, now);
    const copy = eventText(love, event);
    byId('home-view').dataset.special = event ? event.full ? 'full' : 'light' : '';
    if (event && copy.name) txt('milestone', copy.name);
    if (event?.full) {
      if (safePhoto(copy.photo)) photo('heroImg', safePhoto(copy.photo));
      txt('hero-kicker', labels.specialKicker || labels.kicker);
    } else txt('hero-kicker', labels.kicker);
    txt('hero-wish', event?.full ? copy.wish : '');
    byId('hero-wish').hidden = !event?.full || !copy.wish;
    txt('next-wish', event && !event.full ? copy.wish : '');
    byId('next-wish').hidden = !event || event.full || !copy.wish;
  }
}

function imageMarkup(path, w, h, baseline) {
  const src = safePhoto(path);
  const img = src ? `<img src="${esc(src)}" alt="" width="${w}" height="${h}" loading="lazy">` : '';
  return img && !baseline ? '<div class="photo-grain">' + img + '</div>' : img;
}

export function renderOtherCards(love, labels, photos, now, baseline) {
  if (baseline) {
    const song = love.playlist[0] ?? {};
    for (const id of ['songBg', 'songCover']) photo(id, safePhoto(song.cover));
    txt('songTitle', song.title);
    txt('songArtist', song.artist);
    txt('songNote', song.note);
    txt('songAt', song.at);
    txt('songLen', song.length);
    const seconds = (s) => String(s ?? '').split(':').reduce((p, q) => p * 60 + Number(q), 0);
    byId('songProg').style.width = `${seconds(song.length) ? seconds(song.at) / seconds(song.length) * 100 : 0}%`;
  }
  const photoCount = baseline ? love.album?.count : photos.length;
  const recent = baseline ? photos : [...photos].sort((a, b) => Number(!!b.best) - Number(!!a.best) ||
    String(b.taken || b.ym).localeCompare(String(a.taken || a.ym)));
  put('mosaic', recent.slice(0, 5).map((p) => imageMarkup(p.s, 400, 400, baseline)).join(''));
  txt('albumCount', photoCount);
  txt('cityCount', love.cities.length);

  const ordered = baseline ? love.things : [...love.things].sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')));
  const selected = baseline ? 0 : dailyIndex(now, ordered.length);
  const history = baseline ? null : onThisDay(photos, now);
  const things = selected < 0 ? [] : [...ordered.slice(selected), ...ordered.slice(0, selected)];
  const pages = history ? [{ photo: history.photo.s, text: template(labels.onThisDay, { n: history.years, city: history.photo.city }), date: history.photo.taken?.slice(0, 10) }, ...things] : things;
  let item = 0;
  let turning = false;
  const thingPhoto = byId('thing-photo');
  thingPhoto.classList.toggle('photo-grain', !baseline);
  const drawThing = () => {
    const thing = pages[item];
    photo('thingImg', safePhoto(thing?.photo));
    thingPhoto.hidden = byId('thingImg').hidden;
    byId('thing-quote').hidden = baseline || !thing?.text || !byId('thingImg').hidden;
    txt('thingText', thing?.text);
    txt('thingDate', dateDisplay(thing?.date));
    txt('thingIdx', thing ? `${item + 1} / ${pages.length}` : '');
  };
  for (const [id, delta] of [['prev', -1], ['nextBtn', 1]]) {
    byId(id).hidden = pages.length < 2;
    byId(id).onclick = async () => {
      if (turning || pages.length < 2) return;
      turning = true;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)');
      const nodes = [thingPhoto, byId('thingText'), byId('thing-quote')];
      const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
      const motion = (offset, enter) => Promise.allSettled(nodes.filter((node) => !node.hidden).map((node) => {
        const still = { opacity: 1, transform: 'none' };
        const out = { opacity: 0, transform: `translateX(${offset}px)` };
        return node.animate(enter ? [out, still] : [still, out], { duration: 150, easing, fill: enter ? 'none' : 'backwards' }).finished;
      }));
      if (!baseline && !reduce.matches) await motion(-delta * 16, false);
      item = (item + delta + pages.length) % pages.length;
      drawThing();
      if (!baseline && !reduce.matches) await motion(delta * 16, true);
      turning = false;
    };
  }
  drawThing();

  const done = love.wishes.filter((w) => w?.done).length;
  const pct = love.wishes.length ? Math.round(done / love.wishes.length * 100) : 0;
  txt('wishDone', done);
  txt('wishAll', `/ ${love.wishes.length}`);
  txt('wishPct', template(labels.wishProgress, { n: pct }));
  byId('wishBar').style.width = `${pct}%`;
  put('wishList', [...love.wishes].sort((a, b) => Number(!!a.done) - Number(!!b.done)).slice(0, 5)
    .map((w) => `<li${w.done ? ' class="done"' : ''}>${esc(w.text)}</li>`).join(''));

  const letter = [...love.letters].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
  const letterDot = byId('letter-new');
  if (!baseline) {
    let opened;
    try { opened = JSON.parse(localStorage.getItem('lb.opened') || '[]'); } catch { opened = []; }
    letterDot.toggleAttribute('hidden', !letter || (Array.isArray(opened) && opened.includes(letter.no)));
  }
  txt('letterTo', letter?.to);
  const left = baseline ? daysBetween(now, letter?.unlock) : null;
  if (letter && left !== null) {
    put('letterInfo', esc(left > 0 ? labels.legacyLocked : labels.legacyUnlocked).replace('{no}', esc(letter.no)).replace('{days}', `<b>${left}</b>`));
  } else {
    txt('letterInfo', letter ? template(labels.letterMeta, { no: letter.no, date: dateDisplay(letter.date) }) : '');
  }
  put('stats', [[love.cities.length, 'cities'], [photoCount, 'photos'], [love.stats.movies, 'movies'], [love.stats.meals, 'meals']]
    .map(([value, key]) => `<div><b>${esc(value)}</b><span>${esc(labels.stats?.[key])}</span></div>`).join(''));
  put('tl', love.events.map((e) => `<li${e.key ? ' class="key"' : ''}>
    ${imageMarkup(e.photo, 400, 300, baseline)}<div class="meta">${baseline ? '' : '<span class="dot-marker" aria-hidden="true"></span>'}<time>${esc(formatDate(e.date))}</time></div>
    <h3>${esc(e.title)}</h3><p>${esc(e.place)}</p></li>`).join(''));
}
