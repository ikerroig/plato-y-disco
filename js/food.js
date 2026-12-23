// Diario de comidas.
import { $, esc, num, fmt, inp, day, shift, dayName, icon, sheet, closeAll, on, ask, toast, debounce } from './ui.js';
import { all, get, put, del, kv, uid } from './store.js';
import { byCode, search, validCode, normCode } from './off.js';
import { GENERIC } from './foods-data.js';
import { scan } from './scanner.js';

export const NUT = [ // clave, nombre, decimales, es subapartado
  ['kcal', 'Energía (kcal)', 0], ['fat', 'Grasas', 1], ['satfat', 'de las cuales saturadas', 1, 1], ['carbs', 'Hidratos de carbono', 1],
  ['sugars', 'de los cuales azúcares', 1, 1], ['fiber', 'Fibra', 1], ['protein', 'Proteínas', 1], ['salt', 'Sal', 2],
];
const MACROS = [['p', 'protein', 'Proteína', 4], ['c', 'carbs', 'Hidratos', 4], ['f', 'fat', 'Grasa', 9]];
// Ingestas de referencia de un adulto medio (Reglamento UE 1169/2011); la fibra no tiene
// valor en el reglamento y usa los 25 g de la EFSA. Se cambian en Ajustes.
export const DEFAULT_GOALS = { kcal: 2000, protein: 50, carbs: 260, sugars: 90, fat: 70, satfat: 20, fiber: 25, salt: 6 };
export const goals = () => ({ ...DEFAULT_GOALS, ...kv('goals', {}) });
const MEALS = ['Desayuno', 'Almuerzo', 'Comida', 'Merienda', 'Cena'];
const mealNow = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h < 5 ? 4 : h < 11 ? 0 : h < 13 ? 1 : h < 16.5 ? 2 : h < 20 ? 3 : 4; };

export const S = { date: day(), refresh() {} };
export const entriesOf = d => all('entries').filter(e => e.date === d).sort((a, b) => a.ts - b.ts);
export function totals(list) { // un dato desconocido no cuenta como 0: se avisa de cuantos faltan
  const sum = {}, miss = {};
  for (const [k] of NUT) {
    sum[k] = 0; miss[k] = 0;
    for (const e of list) e.per100[k] == null ? miss[k]++ : sum[k] += e.per100[k] * e.qty / 100;
  }
  return { sum, miss };
}
const kcalOf = e => (e.per100.kcal ?? 0) * e.qty / 100;

// El anillo se llena con las calorias del dia, repartidas por macronutriente.
function ring(mk, tot, load) {
  let at = 0;
  const arcs = tot ? mk.map(([c, v]) => { const w = v / tot * load, h = `<circle class="${c}" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${w} 100" stroke-dashoffset="${-at}"/>`; at += w; return h; }).join('') : '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/>${arcs}</svg>`;
}

export function view() {
  const d = S.date, list = entriesOf(d), { sum, miss } = totals(list), g = goals(), left = g.kcal - sum.kcal;
  const mk = MACROS.map(([c, k, , f]) => [c, sum[k] * f]), tot = mk.reduce((a, x) => a + x[1], 0);
  const load = Math.min(1, sum.kcal / g.kcal) * 100;
  const yest = entriesOf(shift(d, -1));
  return `<header class="top"><div class="wrap">
    <div class="row"><button class="ico" data-do="goDay" data-n="-1" aria-label="Día anterior">${icon('left')}</button>
      <h1 class="grow" style="text-align:center;font-size:24px">${esc(dayName(d))}</h1>
      <button class="ico" data-do="goDay" data-n="1" aria-label="Día siguiente">${icon('right')}</button></div>
    <div class="day"><div class="ring" role="img" aria-label="${fmt(sum.kcal)} de ${fmt(g.kcal)} kcal">${ring(mk, tot, load)}
        <div><span class="big num" id="kcal">${fmt(sum.kcal)}</span><span class="sm">de ${fmt(g.kcal)} kcal</span></div></div>
      <div class="bars">${MACROS.map(([c, k, n]) => `<div><div class="row"><span class="grow">${n}</span><span class="num"><b>${fmt(sum[k])}</b> <span class="mute">/ ${fmt(g[k])} g</span></span></div><div class="track"><i class="${c}" style="width:${Math.min(100, sum[k] / g[k] * 100)}%"></i></div></div>`).join('')}
        <p class="left">${left >= 0 ? `Te quedan <b class="num">${fmt(left)} kcal</b>` : `<b class="num">${fmt(-left)} kcal</b> por encima`}</p></div></div>
    <div class="grid2" style="margin-top:18px"><button class="btn" data-do="scan">${icon('scan')}Escanear</button><button class="btn alt" data-do="add">${icon('search')}Buscar</button></div>
  </div></header>
  <div class="wrap">${MEALS.map((m, i) => {
    const l = list.filter(e => e.meal === i), y = yest.filter(e => e.meal === i);
    return `<div class="meal"><div class="row"><h2 class="grow">${m}</h2>${l.length ? `<b class="num">${fmt(l.reduce((a, e) => a + kcalOf(e), 0))} kcal</b>` : ''}
      <button class="ico" data-do="add" data-meal="${i}" aria-label="Añadir a ${m}">${icon('plus')}</button></div>
      ${l.length ? `<ul class="list">${l.map(e => `<li><button class="item" data-do="editEntry" data-id="${esc(e.id)}"><span class="grow"><span class="t">${esc(e.name)}</span><span class="sm mute">${fmt(e.qty, 1)} ${esc(e.unit)}${e.brand ? ' · ' + esc(e.brand) : ''}</span></span><span class="v num">${e.per100.kcal == null ? '–' : fmt(kcalOf(e))}</span></button></li>`).join('')}</ul>`
        : y.length ? `<button class="link sm" data-do="copyMeal" data-meal="${i}">Copiar del día anterior (${y.length})</button>` : ''}</div>`;
  }).join('')}
  <section><h2>Total del día</h2><div class="nut" style="margin-top:8px">${NUT.map(([k, n, dec, sub]) => `<span class="${sub ? 'sub' : ''}">${n}${miss[k] ? `<br><span class="sm mute">sin dato en ${miss[k]} alimento${miss[k] > 1 ? 's' : ''}</span>` : ''}</span><span class="right num"><b>${fmt(sum[k], dec)}${k === 'kcal' ? '' : ' g'}</b> <span class="mute sm">/ ${fmt(g[k], 1)}</span></span>`).join('')}</div></section></div>`;
}

// ---- Buscar y anadir ----
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fromEntry = e => ({ ...(get('products', e.productId) || GENERIC.find(g => g.id === e.productId) || { id: e.productId, name: e.name, brand: e.brand, per100: e.per100, unit: e.unit }), last: e.qty });
function recents() {
  const seen = new Map();
  for (const e of all('entries').sort((a, b) => b.ts - a.ts)) { if (!seen.has(e.productId)) seen.set(e.productId, fromEntry(e)); if (seen.size >= 25) break; }
  return [...seen.values()];
}
function localSearch(q) {
  const w = plain(q).split(/\s+/).filter(Boolean);
  return [...recents(), ...all('products'), ...GENERIC].filter((p, i, a) => a.findIndex(x => x.id === p.id) === i && w.every(x => plain(p.name + ' ' + p.brand).includes(x))).slice(0, 40);
}
let shown = [], target = {};
const rows = l => { shown = l; return `<ul class="list">${l.map((p, i) => `<li><button class="item" data-do="pick" data-i="${i}"><span class="grow"><span class="t">${esc(p.name)}</span><span class="sm mute">${p.brand ? esc(p.brand) + ' · ' : ''}por 100 ${esc(p.unit)}${p.source === 'gen' ? ' · valor medio' : ''}</span></span><span class="v num">${fmt(p.per100.kcal)}</span></button></li>`).join('')}</ul>`; };

function addSheet(meal) {
  target = { meal };
  const d = sheet('Añadir a ' + MEALS[meal].toLowerCase(), `
    <form class="row" data-submit="searchOff"><input id="q" name="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Arroz, yogur, marca…" aria-label="Buscar alimento" data-in="typing"><button class="btn alt" type="button" data-do="scan" data-meal="${meal}" aria-label="Escanear código">${icon('scan')}</button></form>
    <div id="res"></div>
    <button class="btn alt wide" data-do="newFood">Crear alimento a mano</button>`, { full: true });
  paint(d, '');
}
function paint(d, q) {
  const l = q.trim() ? localSearch(q) : recents();
  $('#res', d).innerHTML = q.trim()
    ? `${l.length ? rows(l) : '<p class="mute">No lo tienes guardado.</p>'}<button class="btn wide" style="margin-top:12px" data-do="goOff">Buscar productos envasados</button>`
    : l.length ? `<h3>Recientes</h3>${rows(l)}` : `<p class="mute">Escribe un alimento o escanea su código. Lo que uses aparecerá aquí para repetirlo.</p>`;
}
async function online(d) {
  const q = $('#q', d).value.trim(), res = $('#res', d);
  if (q.length < 2) return;
  res.innerHTML = '<p>Buscando en Open Food Facts…</p>';
  try {
    const l = await search(q);
    if ($('#q', d)?.value.trim() !== q) return;
    res.innerHTML = l.length ? rows(l) : '<p>Ningún producto con datos para esa búsqueda.</p>';
  } catch (e) { res.innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
}

// Los escaneados se guardan en el dispositivo: la segunda vez salen al instante y sin conexion.
const saved = p => { if (p.source === 'gen' || p.id) return p; const id = p.code ? 'c:' + p.code : uid(); return get('products', id) || { ...p, id }; };

async function lookup(code) {
  const own = all('products').find(p => p.code === code);
  if (own) return qtySheet(own);
  const wait = sheet('Buscando producto', `<p>Consultando el código ${esc(code)}…</p>`);
  let p = null, err;
  try { p = await byCode(code); } catch (e) { err = e; }
  if (!wait.isConnected) return; // lo ha cerrado mientras buscaba
  wait.close();
  if (err) return sheet('No se ha podido buscar', `<p>${esc(err.message)}</p><button class="btn wide" data-do="retry" data-code="${esc(code)}">Reintentar</button><button class="btn alt wide" data-do="newFood" data-code="${esc(code)}">Meter los datos a mano</button>`);
  if (!p) return foodForm({ code }, 'Este código no está en Open Food Facts. Copia los datos de la etiqueta y quedará guardado para la próxima vez.');
  p = saved(p);
  if (!p.name || p.per100.kcal == null) return foodForm(p, 'La ficha de este producto está incompleta. Rellena lo que falta con la etiqueta.');
  put('products', p);
  qtySheet(p);
}

function qtySheet(p, entry) {
  const u = esc(p.unit || 'g'), meal = entry?.meal ?? target.meal ?? mealNow(), start = entry?.qty ?? p.last ?? p.serving ?? 100;
  const opts = [[p.serving, 'Ración'], [100, ''], [p.pack && p.pack / 2, 'Medio envase'], [p.pack, 'Envase'], [p.last, 'Última vez']].filter(([v], i, a) => v > 0 && a.findIndex(x => x[0] === v) === i);
  const d = sheet(p.name, `
    ${p.brand ? `<p class="mute">${esc(p.brand)}</p>` : ''}
    <div><div class="qty"><button class="ico" data-step="-10" aria-label="Quitar 10">−10</button><input id="qty" inputmode="decimal" autocomplete="off" value="${inp(start)}" aria-label="Cantidad"><b style="font-size:22px">${u}</b><button class="ico" data-step="10" aria-label="Sumar 10">+10</button></div>
    <div class="chips" style="margin-top:12px">${opts.map(([v, n]) => `<button class="chip" data-v="${v}">${n ? n + ' · ' : ''}${fmt(v, 1)} ${u}</button>`).join('')}</div></div>
    <label class="f">Comida<select id="meal">${MEALS.map((m, i) => `<option value="${i}" ${i === meal ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <div class="nut" id="calc"></div>
    ${p.source === 'off' ? '<p class="sm mute">Datos de Open Food Facts, que rellenan los usuarios. Si no cuadran con la etiqueta, corrígelos.</p>' : p.source === 'gen' ? '<p class="sm mute">Valores medios orientativos. Mira si es en crudo o cocinado antes de pesarlo.</p>' : ''}
    ${p.source !== 'gen' && get('products', p.id) ? `<button class="link" id="fix">Corregir los datos del alimento</button>` : ''}
    <div class="foot ${entry ? 'grid2' : ''}">${entry ? '<button class="btn bad" id="rm">Eliminar</button>' : ''}<button class="btn wide" id="ok">${entry ? 'Guardar' : 'Añadir'}</button></div>`);
  const q = $('#qty', d);
  const calc = () => {
    const v = num(q.value), ok = v > 0 && v <= 10000;
    $('#ok', d).disabled = !ok;
    $('#calc', d).innerHTML = NUT.map(([k, n, dec, sub]) => `<span class="${sub ? 'sub' : ''}">${n}</span><b class="right num">${p.per100[k] == null ? 'sin dato' : ok ? fmt(p.per100[k] * v / 100, dec) + (k === 'kcal' ? '' : ' g') : '–'}</b>`).join('');
  };
  q.oninput = calc;
  q.onfocus = () => q.select();
  d.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { q.value = inp(Math.max(0, (num(q.value) || 0) + +b.dataset.step)); calc(); });
  d.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { q.value = inp(+b.dataset.v); calc(); });
  if ($('#fix', d)) $('#fix', d).onclick = () => { d.close(); foodForm(get('products', p.id), '', entry); };
  if (entry) $('#rm', d).onclick = () => { del('entries', entry.id); closeAll(); S.refresh(); toast('Eliminado', 'Deshacer', () => { put('entries', entry); S.refresh(); }); };
  $('#ok', d).onclick = () => {
    const qty = num(q.value), m = +$('#meal', d).value, pr = saved(p);
    if (pr.source !== 'gen' && !entry) { const { last, ...x } = pr; put('products', x); }
    // Se guarda una copia de los valores: corregir un alimento no reescribe dias pasados.
    const e = put('entries', { id: entry?.id ?? uid(), ts: entry?.ts ?? Date.now(), date: entry?.date ?? S.date, meal: m, productId: pr.id, name: pr.name, brand: pr.brand || '', unit: pr.unit || 'g', per100: { ...pr.per100 }, qty });
    closeAll(); target = {}; S.refresh();
    toast(entry ? 'Guardado' : `Añadido a ${MEALS[m].toLowerCase()}`, entry ? '' : 'Deshacer', () => { del('entries', e.id); S.refresh(); });
  };
  calc();
}

function foodForm(p = {}, note = '', entry) {
  const n = p.per100 || {}, f = (id, l, v, ex = '') => `<label class="f">${l}<input id="f-${id}" name="${id}" inputmode="decimal" autocomplete="off" value="${inp(v)}" ${ex}></label>`;
  const d = sheet(p.name ? 'Datos del alimento' : 'Nuevo alimento', `<form class="stackv">
    ${note ? `<div class="warn">${esc(note)}</div>` : ''}
    <label class="f">Nombre<input id="f-name" name="name" required maxlength="120" autocomplete="off" value="${esc(p.name)}"></label>
    <div class="grid2"><label class="f">Marca (opcional)<input id="f-brand" name="brand" maxlength="80" autocomplete="off" value="${esc(p.brand)}"></label>
    <label class="f">Se mide en<select id="f-unit" name="unit"><option value="g">gramos</option><option value="ml" ${p.unit === 'ml' ? 'selected' : ''}>mililitros</option></select></label></div>
    <h3>Por cada 100 g o ml</h3>
    <div class="grid2">${NUT.map(([k, l]) => f(k, k === 'satfat' ? 'Saturadas (g)' : k === 'sugars' ? 'Azúcares (g)' : k === 'carbs' ? 'Hidratos (g)' : k === 'kcal' ? l : l + ' (g)', n[k], k === 'kcal' ? 'required' : '')).join('')}</div>
    <div class="grid2">${f('serving', 'Una ración (opcional)', p.serving)}${f('pack', 'Envase entero (opcional)', p.pack)}</div>
    <label class="f">Código de barras (opcional)<input id="f-code" name="code" inputmode="numeric" autocomplete="off" value="${esc(p.code)}"></label>
    <div class="warn" id="ferr" hidden></div><button class="btn wide">Guardar y seguir</button></form>`, { full: true });
  $('form', d).onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target)), per100 = {};
    const bad = t => { const x = $('#ferr', d); x.hidden = false; x.textContent = t; x.scrollIntoView({ block: 'center' }); };
    for (const k of [...NUT.map(x => x[0]), 'serving', 'pack']) {
      const x = num(v[k]);
      if (v[k].trim() && (x == null || x < 0)) return bad(`Revisa «${v[k]}»: tiene que ser un número.`);
      if (k === 'serving' || k === 'pack') v[k] = x || null; else per100[k] = x;
    }
    if (!v.name.trim() || per100.kcal == null) return bad('Faltan el nombre o las calorías.');
    if (per100.kcal > 900) return bad('Más de 900 kcal por 100 g es imposible (la grasa pura tiene 900). ¿Has copiado los kJ?');
    if ((per100.fat || 0) + (per100.carbs || 0) + (per100.protein || 0) + (per100.salt || 0) > 105) return bad('Grasas, hidratos y proteínas suman más de 100 g. Comprueba que son los valores por 100 g y no por ración.');
    if (per100.satfat > per100.fat || per100.sugars > per100.carbs) return bad('Las saturadas no pueden superar a las grasas, ni los azúcares a los hidratos.');
    const raw = v.code.replace(/\D/g, '');
    if (raw && !validCode(raw)) return bad('El código de barras no es válido.');
    const code = raw && normCode(raw), clash = code && all('products').find(x => x.code === code && x.id !== p.id);
    if (clash) return bad(`Ese código ya es de «${clash.name}».`);
    const np = put('products', { id: p.id || uid(), code, name: v.name.trim(), brand: v.brand.trim(), unit: v.unit, per100, serving: v.serving, pack: v.pack, source: 'own' });
    d.close();
    qtySheet(np, entry);
  };
}

on({
  goDay: ({ n }) => { S.date = shift(S.date, +n); S.refresh(); },
  scan: ({ meal }) => { closeAll(); target = { meal: meal == null ? undefined : +meal }; scan(lookup); },
  retry: ({ code }) => { closeAll(); lookup(code); },
  add: ({ meal }) => addSheet(meal == null ? mealNow() : +meal),
  typing: debounce((v, _, i) => i.isConnected && paint(i.closest('dialog'), v), 120),
  searchOff: (_, f) => online(f.closest('dialog')),
  goOff: (_, b) => online(b.closest('dialog')),
  pick: ({ i }) => qtySheet(saved(shown[+i])),
  newFood: ({ code }, b) => { const q = $('#q', b.closest('dialog'))?.value.trim(); foodForm({ code, name: q || '' }); },
  editEntry: ({ id }) => { const e = get('entries', id); qtySheet({ ...fromEntry(e), per100: e.per100, name: e.name, last: null }, e); },
  copyMeal: ({ meal }) => {
    const made = entriesOf(shift(S.date, -1)).filter(e => e.meal === +meal).map((e, i) => put('entries', { ...e, id: uid(), date: S.date, ts: Date.now() + i }));
    S.refresh();
    toast('Copiado', 'Deshacer', () => { made.forEach(e => del('entries', e.id)); S.refresh(); });
  },
});
