// R-39、R-48、R-75 照片加载和大图查看
import { make } from '../lib/dom.js';

export const mediaPhoto = /^media\/p\/[a-f0-9]{16}-[sl]\.webp$/;
const safeSize = (value, fallback) => Number.isFinite(value) && value > 0 ? value : fallback;
const captionLine = (item) => [String(item.taken || item.ym || '').slice(0, 10).replaceAll('-', '.'), item.city].filter(Boolean).join(' · ');
let lightbox, loading, request = 0;

function loadLightbox() {
  loading ??= Promise.all([
    import('../../vendor/photoswipe/photoswipe.esm.min.js'),
    new Promise((resolve, reject) => {
      const link = make('link');
      link.rel = 'stylesheet';
      link.href = new URL('../../vendor/photoswipe/photoswipe.css', import.meta.url);
      link.onload = resolve;
      link.onerror = reject;
      document.head.append(link);
    }),
  ]).catch(() => { loading = null; return null; });
  return loading;
}

export async function openPhotos(photos, index, copy, trigger) {
  const current = ++request;
  const ready = await loadLightbox();
  if (!ready || current !== request || !trigger?.isConnected) return;
  lightbox?.destroy();
  const [{ default: PhotoSwipe }] = ready;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const viewer = new PhotoSwipe({
    index,
    appendToEl: trigger.closest('dialog') || document.body,
    dataSource: photos.map((item) => ({
      src: mediaPhoto.test(item.l || '') ? item.l : item.s,
      width: safeSize(item.w, 400), height: safeSize(item.h, 300), alt: item.best ? item.caption || captionLine(item) : captionLine(item),
    })),
    showHideAnimationType: reduced ? 'none' : 'fade',
    padding: { top: 56, right: 0, bottom: 80, left: 0 },
    closeTitle: copy.share?.close || '',
    zoomTitle: '',
    arrowPrevTitle: copy.player?.prev || '',
    arrowNextTitle: copy.player?.next || '',
    errorMsg: copy.common?.imgError || '',
  });
  viewer.on('contentLoadImage', ({ content }) => {
    content.element.width = content.data.width;
    content.element.height = content.data.height;
  });
  viewer.on('uiRegister', () => viewer.ui.registerElement({
    name: 'memory-caption', appendTo: 'root', order: 9,
    onInit(node, psa) {
      const caption = make('p'), date = make('p');
      node.append(caption, date);
      const draw = () => {
        const item = photos[psa.currIndex] || {};
        caption.textContent = item.best ? item.caption || '' : '';
        caption.hidden = !caption.textContent;
        date.textContent = captionLine(item);
      };
      psa.on('change', draw);
      draw();
    },
  }));
  viewer.on('destroy', () => {
    if (lightbox === viewer) lightbox = null;
    trigger.focus({ preventScroll: true });
  });
  lightbox = viewer;
  viewer.init();
}

export function photoFrame(item, copy, { className = '', open } = {}) {
  const frame = make(open ? 'button' : 'div', null, 'photo-frame photo-grain ' + className);
  if (open) {
    frame.type = 'button';
    frame.setAttribute('aria-label', item.caption || captionLine(item));
    frame.addEventListener('click', () => open(frame));
  }
  if (/^[a-z0-9+/]+={0,2}$/i.test(item.lqip || '')) {
    frame.style.setProperty('--lqip', 'url("data:image/webp;base64,' + item.lqip + '")');
  }
  if (!mediaPhoto.test(item.s || '')) return frame;
  const image = make('img');
  image.width = safeSize(item.w, 400);
  image.height = safeSize(item.h, 300);
  image.alt = item.best ? item.caption || captionLine(item) : captionLine(item);
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('load', () => frame.classList.add('photo-loaded'), { once: true });
  image.addEventListener('error', () => {
    frame.classList.add('photo-failed');
    if (open) frame.disabled = true;
    image.replaceWith(make('span', copy.common?.imgError, 'photo-error'));
  }, { once: true });
  image.src = item.s;
  frame.append(image);
  return frame;
}
