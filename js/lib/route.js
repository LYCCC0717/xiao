// R-10、R-11、R-48 Hash 路由与首页滚动恢复
const sections = new Set(['album', 'map', 'things', 'letters', 'moments']);

export function parseRoute(hash) {
  const [pathname, query = ''] = (hash || '#/').slice(1).split('?');
  const match = /^\/(\w+)(?:\/(\d+))?$/.exec(pathname);
  const [, section, letter] = match || [];
  const name = pathname === '/' ? 'home' : sections.has(section) && (!letter || section === 'letters') ? section : 'not-found';
  return { name, letter: letter ? Number(letter) : null, query: new URLSearchParams(query) };
}

export function listenRoutes(draw) {
  let active, homeScroll = 0, visibleHomeScroll = 0, revision = 0;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const track = () => {
    if (active?.name === 'home') visibleHomeScroll = window.scrollY;
  };
  const change = () => {
    const next = parseRoute(location.hash);
    const previous = active;
    if (previous?.name === 'home' && next.name !== 'home') homeScroll = visibleHomeScroll;
    active = next;
    const current = ++revision;
    Promise.resolve(draw(next, previous)).then(() => requestAnimationFrame(() => {
      if (current !== revision) return;
      const preserve = previous?.name === next.name && ['map', 'home'].includes(next.name);
      if (!preserve) {
        window.scrollTo(0, next.name === 'home' ? homeScroll : 0);
      }
      track();
    }));
  };
  addEventListener('scroll', track, { passive: true });
  addEventListener('hashchange', change);
  change();
  return () => {
    removeEventListener('scroll', track);
    removeEventListener('hashchange', change);
  };
}
