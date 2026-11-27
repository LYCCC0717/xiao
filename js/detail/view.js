// R-41、R-74 详情页外壳、进场和 404
import { make } from '../lib/dom.js';
import { renderThings } from './things.js';
import { renderAlbum } from './album.js';
import { renderLetters } from './letters.js';
import { renderMoments } from './moments.js';
import { renderFootprints } from './footprints.js';

const titles = { album: 'Album', map: 'Footprints', things: 'Little Things', letters: 'Letters', moments: 'Moments', 'not-found': '404' };
const renderers = { album: renderAlbum, map: renderFootprints, things: renderThings, letters: renderLetters, moments: renderMoments };
let stop;

export function clearDetail() {
  stop?.();
  stop = null;
}

export function action(label, href) {
  const node = make(href ? 'a' : 'button', label, 'detail-action');
  node.hidden = !label;
  if (href) node.href = href;
  else node.type = 'button';
  return node;
}

function entrance(content) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const ease = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
  const targets = [...content.querySelectorAll('[data-entrance]')];
  const observer = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting)
      .sort((a, b) => targets.indexOf(a.target) - targets.indexOf(b.target))
      .forEach(({ target }, i) => {
        observer.unobserve(target);
        target.classList.remove('detail-waiting');
        target.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 480, delay: i * 40, fill: 'backwards', easing: ease });
      });
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const target of targets) {
    target.classList.add('detail-waiting');
    observer.observe(target);
  }
  return () => observer.disconnect();
}

export function renderDetail(root, context) {
  clearDetail();
  const { route, copy } = context;
  const words = route.name === 'not-found' ? copy.notFound ?? {} : copy[route.name] ?? {};
  const header = make('header', null, 'detail-head');
  const title = make('h1', null, 'detail-title');
  const subtitle = make('p');
  const content = make('div', null, 'detail-content');
  const footer = make('footer', null, 'detail-footer');
  const labels = { name: words.title ?? copy.nav?.[route.name], summary: '' };
  const show = renderers[route.name];
  const section = show?.({ ...context, labels, content, header });
  if (route.name === 'not-found') {
    content.append(make('p', words.text), action(words.action ?? copy.common?.backHome, '#/'));
  }
  title.append(make('em', titles[route.name]), make('span', labels.name));
  subtitle.textContent = labels.summary;
  subtitle.hidden = !labels.summary;
  const back = action('←', '#/');
  back.classList.add('standalone-back');
  if (copy.common?.backHome) back.setAttribute('aria-label', copy.common.backHome);
  header.append(back, title, subtitle);
  footer.append(action(copy.common?.backHome, '#/'));
  root.className = 'detail site-detail detail-' + route.name;
  root.replaceChildren(header, content, footer);
  document.title = labels.documentTitle || 'Our Little World';
  const stopEntrance = entrance(content);
  stop = () => { stopEntrance(); section?.cleanup?.(); };
  const mounted = stop;
  requestAnimationFrame(() => { if (stop === mounted) section?.mounted?.(); });
}
