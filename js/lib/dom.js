// R-05、R-60、R-98、R-140 DOM 与文案工具
export const byId = (id) => document.getElementById(id);
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[ch]);
export const txt = (id, value) => { byId(id).textContent = value ?? ''; };
export const template = (value, fields) => String(value ?? '').replace(/\{(\w+)\}/g, (_, key) => fields[key] ?? '');

export function photo(id, source) {
  const node = typeof id === 'string' ? byId(id) : id;
  node.hidden = !source;
  if (source) node.src = source;
  else node.removeAttribute('src');
}

export function make(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
