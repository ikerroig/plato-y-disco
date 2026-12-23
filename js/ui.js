// Utilidades de interfaz: escape, numeros, fechas, hojas (dialog), avisos y eventos delegados.
export const $ = (q, el = document) => el.querySelector(q);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const num = v => { // admite coma decimal; null si esta vacio o no es valido
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = String(v ?? '').trim().replace(',', '.');
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(t) ? Number(t) : null;
};
export const fmt = (n, d = 0) => n == null ? '–' : n.toLocaleString('es-ES', { maximumFractionDigits: d, useGrouping: 'always' });
export const inp = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');

// Fechas siempre en hora local: toISOString daria el dia anterior de madrugada.
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const shift = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return day(d); };
export const monday = s => shift(s, -((toDate(s).getDay() + 6) % 7));
export const dayName = s => {
  const t = day();
  if (s === t) return 'Hoy';
  if (s === shift(t, -1)) return 'Ayer';
  if (s === shift(t, 1)) return 'Mañana';
  const x = toDate(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
  return x[0].toUpperCase() + x.slice(1);
};
export const clock = s => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`;
};

const I = {
  x: 'M5 5l14 14M19 5L5 19', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l5 5L19 7',
  scan: 'M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10.5 8v8M14 8v8M17 8v8', search: 'M16 16l5 5M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13',
  dots: 'M12 5v.01M12 12v.01M12 19v.01', torch: 'M13 2L5 14h6l-1 8 8-12h-6z', photo: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4',
};
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

// Eventos delegados: los botones llevan data-do="accion" y sobreviven a cada repintado.
const acts = {};
export const on = o => Object.assign(acts, o);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (b && !b.disabled) acts[b.dataset.do]?.(b.dataset, b, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-submit]');
  if (!f) return;
  e.preventDefault();
  acts[f.dataset.submit]?.(Object.fromEntries(new FormData(f)), f, e);
});
document.addEventListener('input', e => { const i = e.target.closest('[data-in]'); if (i) acts[i.dataset.in]?.(i.value, i.dataset, i); });
document.addEventListener('change', e => { const i = e.target.closest('[data-ch]'); if (i) acts[i.dataset.ch]?.(i.value, i.dataset, i); });

export function sheet(title, html, { full = false, onclose } = {}) {
  const d = document.createElement('dialog');
  d.className = full ? 'full' : '';
  d.innerHTML = `<header><h2 class="grow">${esc(title)}</h2><button class="ico" data-do="close" aria-label="Cerrar">${icon('x')}</button></header><div class="body">${html}</div>`;
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); liftToasts(); onclose?.(); });
  document.body.append(d);
  d.showModal();
  liftToasts();
  return d;
}
export const closeAll = () => [...document.querySelectorAll('dialog[open]')].reverse().forEach(d => d.close());
on({ close: (_, b) => b.closest('dialog').close() });

export const ask = (title, text, yes, bad = true) => new Promise(ok => {
  let r = false;
  const d = sheet(title, `<p>${esc(text)}</p><div class="grid2"><button class="btn alt" data-do="close">Cancelar</button><button class="btn ${bad ? 'bad' : ''}" id="yes">${esc(yes)}</button></div>`, { onclose: () => ok(r) });
  $('#yes', d).onclick = () => { r = true; d.close(); };
});

// Los dialog viven en la "top layer": el aviso se cuelga del que este abierto para verse encima.
// Se guarda la referencia porque al quitar un dialog del DOM se iria con el.
const toasts = $('#toasts');
function liftToasts() {
  const o = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (toasts.parentNode !== o) o.append(toasts);
}
export function toast(msg, label, fn) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.append(msg);
  if (label) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { t.remove(); fn(); };
    t.append(b);
  }
  liftToasts();
  toasts.replaceChildren(t);
  setTimeout(() => t.remove(), label ? 6000 : 3500);
}
export const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
