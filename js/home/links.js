// R-60 首页整卡导航、键盘操作和内层控件
import { byId } from '../lib/dom.js';
import { parseDate } from '../lib/dates.js';

export function homeLinks(home, love) {
  const last = parseDate(love.lastDate?.date);
  const latest = [...love.letters].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
  const month = last && String(love.lastDate.date).slice(0, 7);
  const routes = {
    hero: '#/album?view=best', next: '#/moments', last: '#/album?view=time' + (month ? '&month=' + month : ''),
    cal: '#/moments', letter: latest?.no ? '#/letters/' + Number(latest.no) : '#/letters',
    album: '#/album', map: '#/map', thing: '#/things', wish: '#/things?section=wishes', timeline: '#/moments',
  };
  const control = 'a,button,input,select,textarea,[role="button"],[role="link"]';
  for (const [name, href] of Object.entries(routes)) {
    const card = home.querySelector('.' + name);
    card.tabIndex = 0;
    card.setAttribute('role', 'link');
    const label = card.querySelector('.eyebrow, h1, .cal-month');
    if (name !== 'hero' && label) card.setAttribute('aria-label', label.textContent.trim());
    let scrollStart;
    card.addEventListener('pointerdown', (event) => {
      if (!event.target.closest('.tl')) return;
      const scroller = byId('tl');
      scrollStart = [event.clientX, scroller.scrollLeft];
    });
    card.addEventListener('click', (event) => {
      if (scrollStart) {
        const [x, left] = scrollStart;
        scrollStart = null;
        if (Math.abs(x - event.clientX) > 8 || left !== byId('tl').scrollLeft) return;
      }
      const target = event.target.closest(control);
      if (target && target !== card || getSelection()?.toString()) return;
      location.hash = href;
    });
    card.addEventListener('keydown', (event) => {
      if (event.target === card && event.key === 'Enter') {
        event.preventDefault();
        location.hash = href;
      }
    });
  }
}
