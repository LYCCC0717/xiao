// R-34、R-36、R-37 顶栏与小屏菜单
import { byId, make } from './dom.js';

export function attachNavigation(top, nav = {}, baseline) {
  const tabs = top.querySelector('.tabs');
  if (!baseline) {
    const moments = make('a', nav.moments);
    moments.href = '#/moments';
    tabs.append(moments);
    top.classList.add('site-top');
    byId('detail-view').classList.add('site-detail');
  }
  const links = [...tabs.querySelectorAll('a')];
  const menu = byId('site-menu');
  const toggle = byId('site-menu-toggle');
  const close = byId('site-menu-close');
  const mobile = matchMedia('(max-width: 1099px)');
  const menuNav = menu.querySelector('nav');
  if (!baseline) {
    menu.setAttribute('aria-label', nav.menu ?? '');
    menuNav.replaceChildren(...links.map((link) => link.cloneNode(true)));
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      menu.showModal();
      document.documentElement.classList.add('site-menu-open');
      toggle.setAttribute('aria-expanded', 'true');
    });
    close.addEventListener('click', () => menu.close());
    menu.addEventListener('close', () => {
      document.documentElement.classList.remove('site-menu-open');
      toggle.setAttribute('aria-expanded', 'false');
      if (mobile.matches) toggle.focus({ preventScroll: true });
    });
    menuNav.addEventListener('click', (event) => { if (event.target.closest('a')) menu.close(); });
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const items = [close, ...menuNav.querySelectorAll('a')];
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    });
    mobile.addEventListener('change', () => { if (!mobile.matches && menu.open) menu.close(); });
  }
  return (route) => {
    const href = route.name === 'home' ? '#/' : '#/' + route.name;
    for (const link of [...links, ...menuNav.querySelectorAll('a')]) {
      const active = link.getAttribute('href') === href;
      link.classList.toggle('on', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (menu.open) menu.close();
  };
}
