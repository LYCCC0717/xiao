// R-46、R-74、R-78 信件列表、信纸阅读和选区操作
import { make, template } from '../lib/dom.js';
import { formatDate, parseDate } from '../lib/dates.js';
import { envelopeMotion, markOpened, readOpened } from './envelope.js';

const digits = '\u3007\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d';
const ten = '\u5341';
const numeral = (n) => n < 10 ? digits[n] : (n >= 20 ? digits[Math.floor(n / 10)] : '') + ten + (n % 10 ? digits[n % 10] : '');
const nativeDate = (str) => {
  const date = parseDate(str);
  if (!date) return '';
  return String(date.getFullYear()).replace(/\d/g, (digit) => digits[digit]) + '\u5e74' +
    numeral(date.getMonth() + 1) + '\u6708' + numeral(date.getDate()) + '\u65e5';
};
const href = (letter) => '#/letters/' + letter.no;

function button(text, path) {
  const node = make(path ? 'a' : 'button', text, 'detail-action');
  if (path) node.href = path;
  else node.type = 'button';
  node.hidden = !text;
  return node;
}

function shareAction(node, letter, text) {
  node.dispatchEvent(new CustomEvent('site-share', { bubbles: true, detail: { type: 'quote', from: letter.from, date: letter.date, text } }));
}

function list(content, letters, copy, labels) {
  labels.summary = template(copy.summary, { n: letters.length });
  if (!letters.length) { content.append(make('p', copy.empty, 'detail-empty')); return; }
  const opened = new Set(readOpened());
  const grid = make('div', null, 'letter-grid');
  for (const letter of [...letters].reverse()) {
    const link = make('a', null, 'letter-preview paper-texture');
    link.href = href(letter);
    link.dataset.entrance = '';
    const address = make('span', letter.to, 'letter-address');
    const label = make('span', null, 'letter-label');
    label.append(make('time', formatDate(letter.date)), make('strong', letter.title));
    link.append(address, label, make('span', letter.no, 'letter-stamp'));
    if (!opened.has(letter.no)) {
      const dot = make('span', null, 'letter-unopened');
      dot.setAttribute('aria-hidden', 'true');
      link.append(dot);
    }
    grid.append(link);
  }
  content.append(grid);
}

function quoteControl(note, letter, label, footer) {
  const quote = button(label);
  quote.classList.add('letter-quote');
  quote.hidden = true;
  let selected = '';
  const scan = () => {
    const selection = getSelection();
    const text = selection?.toString().trim() ?? '';
    const length = Array.from(text).length;
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const inside = range && note.contains(range.startContainer) && note.contains(range.endContainer);
    const valid = inside && length >= 4 && length <= 60;
    footer.setAttribute('aria-disabled', String(!valid));
    selected = valid ? text : '';
    if (!label || !valid) {
      quote.hidden = true;
      return;
    }
    const bounds = range.getBoundingClientRect();
    selected = text;
    quote.hidden = false;
    quote.style.left = Math.max(8, Math.min(innerWidth - quote.offsetWidth - 8, bounds.left + (bounds.width - quote.offsetWidth) / 2)) + 'px';
    const bottom = getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom');
    quote.style.top = `min(calc(100dvh - ${bottom} - 50px), ${Math.max(8, bounds.bottom + 12)}px)`;
  };
  footer.setAttribute('aria-disabled', 'true');
  for (const control of [quote, footer]) {
    control.addEventListener('pointerdown', (event) => { if (selected) event.preventDefault(); });
    control.addEventListener('click', () => { if (selected) shareAction(control, letter, selected); });
  }
  document.addEventListener('selectionchange', scan);
  addEventListener('scroll', scan, { passive: true });
  return {
    quote,
    cleanup() { document.removeEventListener('selectionchange', scan); removeEventListener('scroll', scan); },
  };
}

export function renderLetters({ love, copy, route, labels, content }) {
  const words = copy.letters ?? {};
  const letters = love.letters.filter((item) => Number.isSafeInteger(item.no)).sort((a, b) => a.no - b.no);
  labels.documentTitle = words.docTitle;
  if (route.letter === null) return list(content, letters, words, labels);
  const index = letters.findIndex((item) => item.no === route.letter);
  if (index < 0) {
    content.append(make('p', words.notFound, 'detail-empty'), button(copy.nav?.letters || words.title, '#/letters'));
    return;
  }
  const letter = letters[index];
  const reader = make('div', null, 'letter-reader');
  reader.tabIndex = -1;
  const paper = make('article', null, 'letter-paper paper-texture');
  const text = make('div', null, 'letter-written');
  if (letter.to) text.append(make('h2', letter.to + '\uff1a'));
  const body = make('div', null, 'letter-body');
  const paragraphs = String(letter.body || '').trim().split(/(?:\r?\n)[\t ]*(?:\r?\n)+/).filter(Boolean);
  body.append(...paragraphs.map((line) => make('p', line.trim())));
  text.append(body);
  if (letter.from) text.append(make('p', letter.from, 'letter-signature'));
  if (parseDate(letter.date)) text.append(make('time', nativeDate(letter.date), 'letter-day'));
  paper.append(text);
  const controls = make('div', null, 'letter-controls');
  if (letters[index - 1]) controls.append(button(words.prev ? '← ' + words.prev : '', href(letters[index - 1])));
  const exportButton = button(words.makeImage);
  controls.append(exportButton);
  if (letters[index + 1]) controls.append(button(words.next ? words.next + ' →' : '', href(letters[index + 1])));
  const { quote, cleanup } = quoteControl(body, letter, words.quoteAction, exportButton);
  reader.append(paper, controls, quote);
  content.append(reader);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (readOpened().includes(letter.no) || reduced) {
    markOpened(letter.no);
    if (!reduced) return { mounted() {
      paper.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
    }, cleanup };
    return { cleanup };
  }
  const envelope = envelopeMotion(reader, letter, copy.public?.skip);
  reader.hidden = true;
  content.prepend(envelope.screen);
  return { mounted: envelope.start, cleanup() { envelope.cleanup(); cleanup(); } };
}
