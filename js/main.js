// R-10、R-11、R-48、R-60 应用启动与视图切换
import { normalize } from './lib/data.js';
import { byId, make } from './lib/dom.js';
import { dateKey, parseDate } from './lib/dates.js';
import { siteNow } from './lib/site-time.js';
import { listenRoutes } from './lib/route.js';
import { renderDateCards, renderOtherCards } from './home/cards.js';
import { renderMap } from './home/map.js';
import { attachUnits } from './home/units.js';
import { attachPlayer } from './home/player.js';
import { homeLinks } from './home/links.js';
import { heroParallax, homeEntrance, timelineEntrance } from './home/motion.js';
import { showPetals } from './home/petals.js';
import { attachNavigation } from './lib/navigation.js';
import { clearDetail, renderDetail } from './detail/view.js';
import { attachDayShare, attachSharing } from './share/preview.js';

function readLabel(copy, path) {
  return path.split('.').reduce((value, key) => value?.[key], copy) ?? '';
}

export function start(input, { afterOpening = false } = {}) {
  const { love, copy, photos } = normalize(input);
  const home = byId('home-view');
  home.toggleAttribute('data-baseline', Boolean(input?.baseline));
  const detail = byId('detail-view');
  const top = byId('topbar');
  let now = parseDate(siteNow());
  const labels = copy.home ?? {};
  top.hidden = false;
  for (const node of document.querySelectorAll('[data-label]')) {
    const label = readLabel(copy, node.dataset.label);
    node.textContent = label;
  }
  for (const node of document.querySelectorAll('[data-aria]')) {
    const label = readLabel(copy, node.dataset.aria);
    if (label) node.setAttribute('aria-label', label);
  }
  for (const [id, key] of [['prev', 'prev'], ['nextBtn', 'next']]) {
    const button = byId(id);
    const name = button.getAttribute('aria-label') || copy.player?.[key];
    if (name) button.setAttribute('aria-label', name);
  }
  const updateNav = attachNavigation(top, copy.nav, input?.baseline);
  renderDateCards(love, labels, now, input?.baseline);
  renderOtherCards(love, labels, photos, now, input?.baseline);
  const resizeHomeMap = renderMap(input?.baseline ? love.cities.filter((c) => Number.isFinite(c?.lon) && Number.isFinite(c?.lat)) : love.cities, input?.baseline);
  const player = input?.baseline ? () => {} : attachPlayer(love.playlist, copy.player);
  let entranceDone = false;
  let routeRevision = 0, outgoing;
  const parallax = input?.baseline ? () => {} : heroParallax(home);
  const petals = () => { if (!home.hidden && home.dataset.special === 'full') showPetals(dateKey(now)); };
  if (!input?.baseline) {
    homeLinks(home, love);
    const update = attachUnits(love, labels);
    attachSharing({ love, copy, photos });
    if (parseDate(love.start)) attachDayShare(home.querySelector('.days'), copy.moments?.makeImage);
    let midnight;
    const calendar = () => {
      clearTimeout(midnight);
      const current = siteNow();
      if (dateKey(current) !== dateKey(now)) {
        now = parseDate(current);
        renderDateCards(love, labels, now, false);
        renderOtherCards(love, labels, photos, now, false);
        player(home.hidden === false);
        update();
        petals();
      }
      const tomorrow = new Date();
      tomorrow.setHours(24, 0, 0, 0);
      midnight = setTimeout(calendar, Math.max(50, Number(tomorrow) - Date.now() + 50));
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) calendar(); });
    calendar();
  }
  return listenRoutes(async (route, previous) => {
    const revision = ++routeRevision;
    const inHome = route.name === 'home';
    const sameMap = route.name === 'map' && previous?.name === 'map';
    const shift = !input?.baseline && previous && !sameMap && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const albumSwap = route.name === 'album' && previous?.name === 'album' &&
      route.query.get('view') !== previous.query.get('view');
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
    outgoing?.cancel();
    if (shift) {
      const oldView = home.hidden ? detail : home;
      const oldPane = albumSwap && oldView.querySelector('.album-pane') || oldView;
      const fade = oldPane.animate([{ opacity: 1 }, { opacity: 0 }], { duration: albumSwap ? 160 : 180, fill: 'forwards', easing });
      outgoing = fade;
      await fade.finished.catch(() => {});
      if (revision !== routeRevision) return;
      fade.cancel();
    }
    home.hidden = !inHome;
    detail.hidden = inHome;
    if (inHome) resizeHomeMap?.();
    player(inHome);
    if (!input?.baseline) {
      if (inHome && !entranceDone) {
        entranceDone = true;
        homeEntrance(home, { afterOpening: afterOpening && !previous });
        timelineEntrance(home.querySelector('.timeline'));
      }
      petals();
      void parallax();
    }
    updateNav(route);
    if (inHome) {
      clearDetail();
      document.title = 'Our Little World';
      let opened;
      try { opened = JSON.parse(localStorage.getItem('lb.opened') || '[]'); } catch { opened = []; }
      const latest = [...love.letters].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
      byId('letter-new').hidden = input?.baseline || !latest || (Array.isArray(opened) && opened.includes(latest.no));
      if (shift) home.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing });
      return;
    }
    if (!input?.baseline) {
      renderDetail(detail, { love, copy, photos, now, route });
      if (shift) {
        const frame = albumSwap && detail.querySelector('.album-pane') || detail;
        frame.animate(albumSwap ? [{ opacity: 0 }, { opacity: 1 }] :
          [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: albumSwap ? 240 : 320, easing });
      }
      return;
    }
    const title = copy[route.name]?.title ?? copy.nav?.[route.name] ?? copy.notFound?.title;
    const back = make('a', copy.common?.backHome);
    back.href = '#/';
    detail.replaceChildren(make('h1', title), back);
  });
}
