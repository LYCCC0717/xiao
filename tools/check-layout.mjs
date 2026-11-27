// R-34、R-98、R-99、R-101 截图前检查可见文字、交互目标和监听浏览器错误
const interactive = 'a[href],button,input:not([type=hidden]),[role=button],[role=link],summary,select,textarea';

function inspect({ mobile, interactive }) {
  const issues = new Set();
  const show = (node) => node.id ? '#' + node.id : node.localName +
    (node.getAttribute('class')?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => '.' + c).join('') ?? '');
  const rect = (node) => node.getBoundingClientRect();
  const visible = (node) => {
    if (node.closest('[hidden], [inert]') || !node.getClientRects().length) return false;
    for (let el = node; el; el = el.parentElement) {
      const css = getComputedStyle(el);
      if (css.visibility !== 'visible' || Number(css.opacity) === 0) return false;
    }
    const box = rect(node);
    return box.width > 0 && box.height > 0;
  };
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  const modal = [...document.querySelectorAll('dialog[open], .pswp--open')].filter(visible).at(-1);
  const within = modal ?? document;
  if (document.documentElement.scrollWidth > innerWidth) issues.add('horizontal overflow :root');
  if (document.documentElement.lang !== 'zh-CN') issues.add('document language :root');
  if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\D|$)/i.test(document.querySelector('meta[name=viewport]')?.content ?? '')) {
    issues.add('zoom disabled meta[viewport]');
  }
  for (const item of within.querySelectorAll('img[src]')) {
    if (!visible(item)) continue;
    if (!item.hasAttribute('alt') && !item.closest('.pswp')) issues.add('missing alt ' + show(item));
    if (!(Number(item.getAttribute('width')) > 0 && Number(item.getAttribute('height')) > 0)) {
      issues.add('missing image dimensions ' + show(item));
    }
  }
  for (const item of within.querySelectorAll(interactive)) {
    if (!visible(item) || item.matches(':disabled')) continue;
    if (!item.hasAttribute('href') && item.namespaceURI === 'http://www.w3.org/2000/svg') continue;
    const box = rect(item.querySelector('.map-hit') ?? item);
    if (mobile && (box.width < 43.99 || box.height < 43.99)) {
      issues.add('touch target ' + show(item) + ' ' + box.width.toFixed(1) + '×' + box.height.toFixed(1));
    }
    if (item.tabIndex < 0 && item.hasAttribute('tabindex')) issues.add('excluded from Tab ' + show(item));
  }
  const walker = document.createTreeWalker(within === document ? document.body : within, NodeFilter.SHOW_TEXT);
  const checked = new Set();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const node = text.parentElement;
    if (!text.data.trim() || checked.has(node) || !node || node.closest('svg, style, script, .sr-only') || !visible(node)) continue;
    checked.add(node);
    const css = getComputedStyle(node);
    if (css.textOverflow === 'ellipsis' || css.webkitLineClamp !== 'none' || node.clientWidth === 0) continue;
    if (node.scrollWidth - node.clientWidth > 2 && css.overflowX !== 'auto' && css.overflowX !== 'scroll') {
      issues.add('text overflow ' + show(node) + ' ' + node.scrollWidth + '>' + node.clientWidth);
    }
    const card = node.closest('.card, .letter-paper, .foot-city, .mini-player');
    if (card && card !== node) {
      let scrolls = false;
      for (let parent = node.parentElement; parent && parent !== card; parent = parent.parentElement) {
        if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth) {
          scrolls = true;
          break;
        }
      }
      if (scrolls) continue;
      const r = document.createRange();
      r.selectNode(text);
      const limit = rect(card);
      if ([...r.getClientRects()].some((b) => b.left < limit.left - 3 || b.right > limit.right + 3)) {
        issues.add('text crosses card ' + show(node) + ' in ' + show(card));
      }
    }
  }
  for (const map of within.querySelectorAll('svg')) {
    const labels = [...map.querySelectorAll('.map-label')].filter(visible);
    for (const [i, node] of labels.entries()) for (const other of labels.slice(i + 1)) {
      if (overlap(rect(node), rect(other))) issues.add('map labels overlap ' + show(map) + ' .map-label[' + i + '] and [' + labels.indexOf(other) + ']');
    }
  }
  const fixed = [...(within === document ? document.body : within).querySelectorAll('*')].filter((n) =>
    !n.closest('svg, .pswp') && getComputedStyle(n).position === 'fixed' && visible(n) && !n.matches('dialog, .sr-only'));
  for (const [i, node] of fixed.entries()) for (const other of fixed.slice(i + 1)) {
    if (node.contains(other) || other.contains(node)) continue;
    if (overlap(rect(node), rect(other))) issues.add('fixed elements overlap ' + show(node) + ' and ' + show(other));
  }
  return [...issues].sort();
}

export function monitorPage(page, origin) {
  const errors = new Set();
  page.on('pageerror', (error) => errors.add('pageerror ' + error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.add('console ' + message.text() + ' ' + message.location().url);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.add('HTTP ' + response.status() + ' ' + response.url());
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) errors.add('external request ' + url.origin);
  });
  return errors;
}

export async function checkLayout(page, mobile) {
  return page.evaluate(inspect, { mobile, interactive });
}

export async function settleImages(page) {
  await page.evaluate(async () => {
    for (const segment of document.querySelectorAll('.album-segment')) segment.style.contentVisibility = 'visible';
    const images = [...document.images].filter((img) => img.getAttribute('src') && !img.closest('[hidden]'));
    for (const image of images) image.loading = 'eager';
    await document.fonts.ready;
    await Promise.allSettled(images.map((img) => img.decode()));
  });
}
