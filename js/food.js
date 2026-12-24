// Diario de comidas.
import { $, esc, num, fmt, inp, day, shift, dayName, icon, sheet, closeAll, on, ask, toast, debounce } from './ui.js';
import { all, get, put, del, kv, setKv, uid } from './store.js';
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

// ---- Medidas propias: "loncha" = 15 g. El diario guarda siempre los gramos; la medida solo acompaña. ----
const measureOf = id => kv('measures', {})[id];
const setMeasure = (id, m) => { const { [id]: _, ...rest } = kv('measures', {}); setKv('measures', m ? { ...rest, [id]: m } : rest); };
function units(name, n) { // plural hasta "de" o "con": rebanadas de pan
  if (n === 1) return name;
  let stop = false;
  return name.split(' ').map(w => { stop ||= /^(de|del|con)$/i.test(w); return stop || /s$/i.test(w) ? w : /ón$/i.test(w) ? w.slice(0, -2) + 'ones' : /z$/i.test(w) ? w.slice(0, -1) + 'ces' : w + (/[aeiouáéó]$/i.test(w) ? 's' : 'es'); }).join(' ');
}
const grams = (n, g) => Math.round(n * g * 100) / 100;
const qtyText = e => e.m ? `${fmt(e.m.n, 2)} ${units(e.m.name, e.m.n)} (${fmt(e.qty, 1)} ${e.unit})` : `${fmt(e.qty, 1)} ${e.unit}`;
function measureForm(p, done) {
  const old = measureOf(p.id), u = p.unit || 'g';
  const d = sheet('Tu medida', `<form class="stackv"><p class="mute">Pesa varias juntas y divide la app: con 5 sale una media más fiable que con una sola.</p>
    <label class="f">Nombre, en singular<input id="m-name" required maxlength="24" autocomplete="off" placeholder="loncha, rebanada, huevo…" value="${esc(old?.name)}"></label>
    <div class="grid2"><label class="f">Cuántas pesas<input id="m-n" inputmode="decimal" autocomplete="off" value="${old ? 1 : 5}"></label><label class="f">Peso total (${esc(u)})<input id="m-g" inputmode="decimal" autocomplete="off" value="${inp(old?.g)}"></label></div>
    <p id="m-res" role="status"></p><button class="btn wide" id="m-ok">Guardar medida</button>${old ? '<button type="button" class="btn bad wide" id="m-rm">Quitar medida</button>' : ''}</form>`);
  const read = () => { const n = num($('#m-n', d).value), t = num($('#m-g', d).value), g = n > 0 && t > 0 ? grams(1, t / n) : 0; return g > 0 && g <= 5000 ? g : null; };
  const calc = () => { const g = read(); $('#m-ok', d).disabled = !g; $('#m-res', d).textContent = g ? `1 ${$('#m-name', d).value.trim() || 'unidad'} = ${fmt(g, 2)} ${u}` : 'Pon cuántas pesas y lo que pesan juntas.'; };
  d.addEventListener('input', calc);
  $('form', d).onsubmit = e => {
    e.preventDefault();
    const name = $('#m-name', d).value.trim().toLowerCase().replace(/\s+/g, ' '), g = read();
    if (!name || !g) return;
    setMeasure(p.id, { name, g, on: true }); d.close(); done(measureOf(p.id));
  };
  if (old) $('#m-rm', d).onclick = () => { setMeasure(p.id); d.close(); done(); };
  calc();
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
  <div class="wrap">${d === day() && backupDue() ? `<div class="note" id="backupnote"><p><b>Guarda una copia</b><br>${kv('backup') ? 'Hace dos semanas o más de la última.' : 'Aún no has hecho ninguna.'} Tus datos solo están en este dispositivo.</p><div class="row"><button class="btn" data-do="export">Guardar copia</button><button class="link" data-do="backupLater">Ahora no</button></div></div>` : ''}${MEALS.map((m, i) => {
    const l = list.filter(e => e.meal === i), y = yest.filter(e => e.meal === i);
    return `<div class="meal"><div class="row"><h2 class="grow">${m}</h2>${l.length ? `<b class="num">${fmt(l.reduce((a, e) => a + kcalOf(e), 0))} kcal</b>` : ''}
      <button class="ico" data-do="add" data-meal="${i}" aria-label="Añadir a ${m}">${icon('plus')}</button></div>
      ${l.length ? `<ul class="list">${l.map(e => `<li><button class="item" data-do="editEntry" data-id="${esc(e.id)}"><span class="grow"><span class="t">${esc(e.name)}</span><span class="sm mute">${esc(qtyText(e))}${e.brand ? ' · ' + esc(e.brand) : ''}</span></span><span class="v num">${e.per100.kcal == null ? '–' : fmt(kcalOf(e))}</span></button></li>`).join('')}</ul><button class="link sm" data-do="saveMeal" data-meal="${i}">Guardar como comida</button>`
        : `${meals().filter(x => x.meal === i).slice(0, 3).map(x => `<button class="link sm quick" data-do="quickMeal" data-id="${esc(x.id)}" data-meal="${i}">Añadir «${esc(x.name)}»</button>`).join('')}${y.length ? `<button class="link sm quick" data-do="copyMeal" data-meal="${i}">Copiar del día anterior (${y.length})</button>` : ''}`}</div>`;
  }).join('')}
  <section><h2>Total del día</h2><div class="nut" style="margin-top:8px">${NUT.map(([k, n, dec, sub]) => `<span class="${sub ? 'sub' : ''}">${n}${miss[k] ? `<br><span class="sm mute">sin dato en ${miss[k]} alimento${miss[k] > 1 ? 's' : ''}</span>` : ''}</span><span class="right num"><b>${fmt(sum[k], dec)}${k === 'kcal' ? '' : ' g'}</b> <span class="mute sm">/ ${fmt(g[k], 1)}</span></span>`).join('')}</div></section></div>`;
}

// Avisa a los 14 dias de la ultima copia o, si no hay ninguna, del primer dato apuntado.
function backupDue() {
  const t = day(), later = kv('backupLater');
  if (later && t < later) return false;
  let from = kv('backup');
  if (!from) {
    const first = Math.min(...all('entries').map(e => e.ts), ...all('workouts').map(w => w.start));
    if (!Number.isFinite(first)) return false;
    from = day(new Date(first));
  }
  return shift(from, 14) <= t;
}

// ---- Comidas guardadas ----
const meals = () => kv('meals', []);
const keepMeal = m => setKv('meals', [...meals().filter(x => x.id !== m.id), m]);
// Si has corregido un alimento despues de guardar la comida, se usan sus datos actuales.
const fresh = i => {
  const { name, brand, unit, per100 } = fromEntry(i), now = measureOf(i.productId), x = { ...i, name, brand: brand || '', unit: unit || 'g', per100: { ...per100 } };
  if (i.m) { x.m = { ...i.m, g: now?.name === i.m.name ? now.g : i.m.g }; x.qty = grams(x.m.n, x.m.g); }
  return x;
};
const mealKcal = l => l.reduce((a, i) => a + kcalOf(i), 0);
function addItems(name, items, meal) {
  const made = items.map((i, n) => put('entries', { id: uid(), ts: Date.now() + n, date: S.date, meal, ...i }));
  closeAll(); target = {}; S.refresh();
  toast(`«${name}» añadida a ${MEALS[meal].toLowerCase()}`, 'Deshacer', () => { made.forEach(e => del('entries', e.id)); S.refresh(); });
}
function saveMeal(meal) {
  const items = entriesOf(S.date).filter(e => e.meal === meal).map(({ productId, name, brand, unit, per100, qty, m }) => ({ productId, name, brand, unit, per100, qty, ...(m && { m: { ...m } }) }));
  const d = sheet('Guardar como comida', `<form class="stackv"><p class="mute">${esc(items.map(i => i.name).join(', '))}</p><label class="f">Nombre<input id="mealname" required maxlength="60" autocomplete="off" value="${MEALS[meal]} de siempre"></label><button class="btn wide">Guardar</button></form>`);
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    const name = $('#mealname', d).value.trim(), same = meals().find(m => plain(m.name) === plain(name));
    if (!name) return;
    if (same && !await ask('Ya existe', `Ya tienes «${same.name}». ¿La sustituyes por esta?`, 'Sustituir', false)) return;
    keepMeal({ id: same?.id ?? uid(), name, meal, items }); d.close(); S.refresh(); toast('Comida guardada');
  };
}
// Filas con cantidad editable, comunes a comidas guardadas y recetas.
const rowText = x => `${fmt(kcalOf(x))} kcal${x.m ? ` · ${fmt(x.qty, 1)} ${x.unit}` : ''}`;
const itemRows = l => `<ul class="list">${l.map((x, i) => `<li class="ing" data-i="${i}"><span class="grow"><span class="t">${esc(x.name)}</span><span class="sm mute num" data-k>${esc(rowText(x))}</span></span><input id="ing-${i}" inputmode="decimal" autocomplete="off" value="${inp(x.m ? x.m.n : x.qty)}" aria-label="Cantidad de ${esc(x.name)}"><span class="u">${esc(x.m ? units(x.m.name, 2) : x.unit)}</span><button type="button" class="ico" data-rm aria-label="Quitar ${esc(x.name)}">${icon('x')}</button></li>`).join('')}</ul>`;
const okQty = l => l.length && l.every(x => x.qty > 0 && x.qty <= 10000);
function bindRows(box, l, draw, calc) {
  box.oninput = e => { const r = e.target.closest('[data-i]'); if (!r) return; const x = l[+r.dataset.i]; const v = num(e.target.value) ?? 0; if (x.m) { x.m.n = v; x.qty = grams(v, x.m.g); } else x.qty = v; $('[data-k]', r).textContent = rowText(x); calc(); };
  box.onclick = e => { const r = e.target.closest('[data-rm]')?.closest('[data-i]'); if (r) { l.splice(+r.dataset.i, 1); draw(); } };
}
function openMeal(id) {
  const m = meals().find(x => x.id === id), l = m.items.map(fresh), meal = target.meal ?? m.meal;
  const d = sheet(m.name, `<div id="mealitems"></div><label class="f">Añadir a<select id="meal">${MEALS.map((n, i) => `<option value="${i}" ${i === meal ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="grid2"><button class="btn alt" id="mealkeep">Guardar cambios</button><button class="btn bad" id="mealrm">Eliminar</button></div><p class="sm mute">Si cambias cantidades y solo añades, la comida guardada se queda como estaba.</p>
    <div class="foot"><button class="btn wide" id="mealadd"></button></div>`, { full: true });
  const calc = () => { $('#mealadd', d).textContent = `Añadir · ${fmt(mealKcal(l))} kcal`; $('#mealadd', d).disabled = $('#mealkeep', d).disabled = !okQty(l); };
  const draw = () => { $('#mealitems', d).innerHTML = itemRows(l); calc(); };
  bindRows($('#mealitems', d), l, draw, calc);
  $('#mealadd', d).onclick = () => addItems(m.name, l, +$('#meal', d).value);
  $('#mealkeep', d).onclick = () => { keepMeal({ ...m, meal: +$('#meal', d).value, items: l.map(x => ({ ...x, ...(x.m && { m: { ...x.m } }) })) }); S.refresh(); toast('Cambios guardados'); };
  $('#mealrm', d).onclick = () => { const old = meals(); setKv('meals', old.filter(x => x.id !== id)); closeAll(); S.refresh(); toast('Comida eliminada', 'Deshacer', () => { keepMeal(m); S.refresh(); }); };
  draw();
}

// ---- Recetas: se guardan como un alimento mas, con sus ingredientes ----
// Mientras se elige un ingrediente la receta sigue abierta debajo; top() cierra solo lo que hay encima.
const base = () => [...document.querySelectorAll('dialog[open]')].findLast(d => d.useFood);
function top() { const l = [...document.querySelectorAll('dialog[open]')]; l.slice(l.indexOf(base()) + 1).reverse().forEach(d => d.close()); }
function recipeOf(r) {
  const raw = r.items.reduce((a, x) => a + x.qty, 0), weight = r.weight || raw, per100 = {};
  for (const [k] of NUT) per100[k] = weight && r.items.every(x => x.per100[k] != null) ? r.items.reduce((a, x) => a + x.per100[k] * x.qty, 0) / weight : null;
  return { raw, weight, per100, serving: weight / r.servings };
}
function recipeForm(p, entry, draft) {
  const r = draft ?? { name: p?.name ?? '', servings: p?.recipe?.servings ?? 4, weight: p?.recipe?.weight ?? null, items: (p?.recipe?.items ?? []).map(x => ({ ...x, ...(x.m && { m: { ...x.m } }) })) };
  const start = JSON.stringify(r);
  let ok = false;
  const d = sheet(p?.recipe ? 'Editar receta' : 'Nueva receta', `<label class="f">Nombre<input id="rname" maxlength="120" autocomplete="off" value="${esc(r.name)}"></label>
    <div><h3>Ingredientes</h3><div id="ritems"></div><button class="btn alt wide" id="radd" style="margin-top:10px">Añadir ingrediente</button></div>
    <div class="grid2"><label class="f">Raciones que salen<input id="rserv" inputmode="decimal" autocomplete="off" value="${inp(r.servings)}"></label><label class="f">Peso ya cocinado (g)<input id="rweight" inputmode="decimal" autocomplete="off" value="${inp(r.weight)}"></label></div>
    <p class="sm mute">El peso cocinado es opcional. Si lo pones, podrás apuntar por gramos con exactitud, porque al cocinar se gana o se pierde agua.</p>
    <div class="nut" id="rcalc"></div>${p?.recipe ? '<button class="btn bad wide" id="rrm">Eliminar receta</button>' : ''}<div class="foot"><button class="btn wide" id="rok">Guardar y seguir</button></div>`, {
    full: true, onclose: () => { if (!ok && JSON.stringify(r) !== start) toast('Cambios descartados', 'Recuperar', () => recipeForm(p, entry, r)); },
  });
  const calc = () => {
    const good = okQty(r.items) && r.servings > 0 && (r.weight == null || r.weight > 0);
    $('#rok', d).disabled = !good;
    const c = good && recipeOf(r);
    $('#rcalc', d).innerHTML = good ? `<b>Por ración</b><b class="right num">${fmt(c.serving)} g</b>` + NUT.map(([k, n, dec, sub]) => `<span class="${sub ? 'sub' : ''}">${n}</span><b class="right num">${c.per100[k] == null ? 'sin dato' : fmt(c.per100[k] * c.serving / 100, dec) + (k === 'kcal' ? '' : ' g')}</b>`).join('') : '';
  };
  const draw = () => { $('#ritems', d).innerHTML = r.items.length ? itemRows(r.items) : '<p class="mute">Añade lo que lleva, con la cantidad total de la receta.</p>'; calc(); };
  bindRows($('#ritems', d), r.items, draw, calc);
  $('#rname', d).oninput = e => { r.name = e.target.value; };
  $('#rserv', d).oninput = e => { r.servings = num(e.target.value); calc(); };
  $('#rweight', d).oninput = e => { r.weight = e.target.value.trim() ? num(e.target.value) ?? 0 : null; calc(); };
  $('#radd', d).onclick = () => { d.useFood = (f, qty, m) => { r.items.push({ productId: f.id, name: f.name, brand: f.brand || '', unit: f.unit || 'g', per100: { ...f.per100 }, qty, ...(m && { m }) }); draw(); }; addSheet(); };
  if (p?.recipe) $('#rrm', d).onclick = () => { ok = true; const old = get('products', p.id); del('products', p.id); closeAll(); S.refresh(); toast('Receta eliminada', 'Deshacer', () => { put('products', old); S.refresh(); }); };
  $('#rok', d).onclick = () => {
    if (!r.name.trim()) { $('#rname', d).focus(); return toast('Ponle un nombre'); }
    const c = recipeOf(r);
    if (c.per100.kcal > 900) return toast('Más de 900 kcal por 100 g es imposible: revisa el peso cocinado');
    const np = put('products', { id: p?.id ?? uid(), code: '', name: r.name.trim(), brand: '', unit: 'g', per100: c.per100, serving: c.serving, pack: null, source: 'recipe', recipe: { servings: r.servings, weight: r.weight, items: r.items } });
    ok = true; d.close(); qtySheet(np, entry);
  };
  draw();
}

// ---- Buscar y anadir ----
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fromEntry = e => ({ ...(get('products', e.productId) || GENERIC.find(g => g.id === e.productId) || { id: e.productId, name: e.name, brand: e.brand, per100: e.per100, unit: e.unit }), last: e.qty, lastN: e.m?.n });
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
const rows = l => { shown = l; return `<ul class="list">${l.map((p, i) => `<li><button class="item" data-do="pick" data-i="${i}"><span class="grow"><span class="t">${esc(p.name)}</span><span class="sm mute">${p.brand ? esc(p.brand) + ' · ' : ''}por 100 ${esc(p.unit)}${p.source === 'gen' ? ' · valor medio' : p.source === 'recipe' ? ' · receta' : ''}</span></span><span class="v num">${fmt(p.per100.kcal)}</span></button></li>`).join('')}</ul>`; };

function addSheet(meal) {
  const ing = !!base();
  if (!ing) target = { meal };
  const d = sheet(ing ? 'Añadir ingrediente' : 'Añadir a ' + MEALS[meal].toLowerCase(), `
    <form class="row" data-submit="searchOff"><input id="q" name="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Arroz, yogur, marca…" aria-label="Buscar alimento" data-in="typing"><button class="btn alt" type="button" data-do="scan" ${ing ? '' : `data-meal="${meal}"`} aria-label="Escanear código">${icon('scan')}</button></form>
    <div id="res"></div>
    <div class="${ing ? '' : 'grid2'}"><button class="btn alt wide" data-do="newFood">Crear alimento</button>${ing ? '' : '<button class="btn alt wide" data-do="newRecipe">Crear receta</button>'}</div>`, { full: true });
  paint(d, '');
}
function paint(d, q) {
  const l = q.trim() ? localSearch(q) : recents();
  const ms = base() ? [] : meals().filter(m => plain(q).split(/\s+/).every(w => plain(m.name).includes(w)));
  const mine = ms.length ? `<h3>Tus comidas</h3><ul class="list" style="margin-bottom:16px">${ms.map(m => `<li class="row"><button class="item" data-do="openMeal" data-id="${esc(m.id)}"><span class="grow"><span class="t">${esc(m.name)}</span><span class="sm mute">${esc(m.items.map(i => i.name).join(', '))}</span></span><span class="v num">${fmt(mealKcal(m.items.map(fresh)))}</span></button><button class="ico" data-do="quickMeal" data-id="${esc(m.id)}" aria-label="Añadir ${esc(m.name)} entera">${icon('plus')}</button></li>`).join('')}</ul>` : '';
  $('#res', d).innerHTML = mine + (q.trim()
    ? `${l.length ? rows(l) : mine ? '' : '<p class="mute">No lo tienes guardado.</p>'}<button class="btn wide" style="margin-top:12px" data-do="goOff">Buscar productos envasados</button>`
    : l.length ? `<h3>Recientes</h3>${rows(l)}` : `<p class="mute">Escribe un alimento o escanea su código. Lo que uses aparecerá aquí para repetirlo.</p>`);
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
  const meal = entry?.meal ?? target.meal ?? mealNow(), start = entry?.qty ?? p.last ?? p.serving ?? 100, use = !entry && base()?.useFood;
  const opts = [[p.serving, 'Ración'], [100, ''], [p.pack && p.pack / 2, 'Medio envase'], [p.pack, 'Envase'], [p.last, 'Última vez']].filter(([v], i, a) => v > 0 && a.findIndex(x => x[0] === v) === i);
  const d = sheet(p.name, `
    ${p.brand ? `<p class="mute">${esc(p.brand)}</p>` : ''}
    <div><div class="qty"><button class="ico" data-step="-10" aria-label="Quitar 10">−10</button><input id="qty" inputmode="decimal" autocomplete="off" value="${inp(start)}" aria-label="Cantidad"><b id="qunit"></b><button class="ico" data-step="10" aria-label="Sumar 10">+10</button></div>
    <div class="chips" id="qchips" style="margin-top:12px"></div>
    <div class="row wrapr" id="qmode"></div></div>
    ${use ? '' : `<label class="f">Comida<select id="meal">${MEALS.map((m, i) => `<option value="${i}" ${i === meal ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`}
    <div class="nut" id="calc"></div>
    ${p.source === 'off' ? '<p class="sm mute">Datos de Open Food Facts, que rellenan los usuarios. Si no cuadran con la etiqueta, corrígelos.</p>' : p.source === 'gen' ? '<p class="sm mute">Valores medios orientativos. Mira si es en crudo o cocinado antes de pesarlo.</p>' : ''}
    ${p.source !== 'gen' && get('products', p.id) ? `<button class="link" id="fix">${p.recipe || get('products', p.id).recipe ? 'Editar la receta' : 'Corregir los datos del alimento'}</button>` : ''}
    <div class="foot ${entry ? 'grid2' : ''}">${entry ? '<button class="btn bad" id="rm">Eliminar</button>' : ''}<button class="btn wide" id="ok">${entry ? 'Guardar' : 'Añadir'}</button></div>`);
  const q = $('#qty', d);
  // Un registro antiguo conserva el peso que tenia su medida aunque despues la hayas cambiado.
  let ms = entry?.m ?? measureOf(p.id), by = entry ? !!entry.m : !!ms?.on;
  const toN = g => Math.max(.5, Math.round(g / ms.g * 2) / 2);
  const total = () => { const v = num(q.value); return v == null ? null : by ? grams(v, ms.g) : v; };
  const mode = () => {
    $('#qunit', d).textContent = by ? units(ms.name, 2) : p.unit || 'g';
    $('#qunit', d).classList.toggle('long', by);
    d.querySelectorAll('[data-step]').forEach(b => { const s = by ? 1 : 10, neg = b.dataset.step < 0; b.textContent = (neg ? '−' : '+') + s; b.ariaLabel = (neg ? 'Quitar ' : 'Sumar ') + s; });
    $('#qchips', d).innerHTML = (by ? [1, 2, 3, 4, 5].map(v => [v, '', units(ms.name, v)]) : opts.map(([v, n]) => [v, n, p.unit || 'g'])).map(([v, n, t]) => `<button class="chip" data-v="${v}">${n ? n + ' · ' : ''}${fmt(v, 1)}${by ? '' : ' ' + esc(t)}</button>`).join('');
    $('#qmode', d).innerHTML = ms ? `<button class="chip" data-by="" aria-pressed="${!by}">${p.unit === 'ml' ? 'Mililitros' : 'Gramos'}</button><button class="chip" data-by="1" aria-pressed="${by}">${esc(units(ms.name, 2).replace(/^./, c => c.toUpperCase()))}</button><button class="link" id="mset">Cambiar medida</button>` : '<button class="link" id="mset">Medir en lonchas, rebanadas, unidades…</button>';
    calc();
  };
  $('#qmode', d).onclick = e => {
    if (e.target.closest('#mset')) return measureForm(p, m => { const g = total() || 100, had = by; ms = m; by = !!m; q.value = inp(by ? (had ? num(q.value) : toN(g)) : g); mode(); });
    const b = e.target.closest('[data-by]');
    if (!b || !!b.dataset.by === by) return;
    const g = total() || 100;
    by = !by; q.value = inp(by ? toN(g) : g); mode();
  };
  $('#qchips', d).onclick = e => { const b = e.target.closest('[data-v]'); if (b) { q.value = inp(+b.dataset.v); calc(); } };
  const calc = () => {
    const v = total(), ok = v > 0 && v <= 10000;
    $('#ok', d).disabled = !ok;
    $('#calc', d).innerHTML = (by ? `<b>${ok ? esc(qtyText({ m: { n: num(q.value), name: ms.name }, qty: v, unit: p.unit || 'g' })) : '–'}</b><span></span>` : '') + NUT.map(([k, n, dec, sub]) => `<span class="${sub ? 'sub' : ''}">${n}</span><b class="right num">${p.per100[k] == null ? 'sin dato' : ok ? fmt(p.per100[k] * v / 100, dec) + (k === 'kcal' ? '' : ' g') : '–'}</b>`).join('');
  };
  q.oninput = calc;
  q.onfocus = () => q.select();
  d.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { q.value = inp(Math.max(0, (num(q.value) || 0) + Math.sign(b.dataset.step) * (by ? 1 : 10))); calc(); });
  if ($('#fix', d)) $('#fix', d).onclick = () => { d.close(); const cur = get('products', p.id); cur.recipe ? recipeForm(cur, entry) : foodForm(cur, '', entry); };
  if (entry) $('#rm', d).onclick = () => { del('entries', entry.id); closeAll(); S.refresh(); toast('Eliminado', 'Deshacer', () => { put('entries', entry); S.refresh(); }); };
  $('#ok', d).onclick = () => {
    const qty = total(), m = +$('#meal', d)?.value, pr = saved(p), own = by && { m: { name: ms.name, g: ms.g, n: num(q.value) } }, cur = measureOf(pr.id);
    if (!entry && cur && !!cur.on !== by) setMeasure(pr.id, { ...cur, on: by });
    if (pr.source !== 'gen' && !entry) { const { last, lastN, ...x } = pr; put('products', x); }
    if (use) { top(); return use(pr, qty, own && own.m); }
    // Se guarda una copia de los valores: corregir un alimento no reescribe dias pasados.
    const e = put('entries', { id: entry?.id ?? uid(), ts: entry?.ts ?? Date.now(), date: entry?.date ?? S.date, meal: m, productId: pr.id, name: pr.name, brand: pr.brand || '', unit: pr.unit || 'g', per100: { ...pr.per100 }, qty, ...own });
    closeAll(); target = {}; S.refresh();
    toast(entry ? 'Guardado' : `Añadido a ${MEALS[m].toLowerCase()}`, entry ? '' : 'Deshacer', () => { del('entries', e.id); S.refresh(); });
  };
  if (by) q.value = inp(entry ? entry.m.n : p.lastN ?? (p.last ? toN(p.last) : 1));
  mode();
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
  scan: ({ meal }) => { top(); if (!base()) target = { meal: meal == null ? undefined : +meal }; scan(lookup); },
  retry: ({ code }) => { top(); lookup(code); },
  add: ({ meal }) => addSheet(meal == null ? mealNow() : +meal),
  typing: debounce((v, _, i) => i.isConnected && paint(i.closest('dialog'), v), 120),
  searchOff: (_, f) => online(f.closest('dialog')),
  goOff: (_, b) => online(b.closest('dialog')),
  pick: ({ i }) => qtySheet(saved(shown[+i])),
  newFood: ({ code }, b) => { const q = $('#q', b.closest('dialog'))?.value.trim(); foodForm({ code, name: q || '' }); },
  editEntry: ({ id }) => { const e = get('entries', id); qtySheet({ ...fromEntry(e), per100: e.per100, name: e.name, last: null }, e); },
  saveMeal: ({ meal }) => saveMeal(+meal),
  openMeal: ({ id }) => openMeal(id),
  quickMeal: ({ id, meal }) => { const m = meals().find(x => x.id === id); addItems(m.name, m.items.map(fresh), meal == null ? target.meal ?? m.meal : +meal); },
  newRecipe: (_, b) => recipeForm({ name: $('#q', b.closest('dialog')).value.trim() }),
  backupLater: () => { setKv('backupLater', shift(day(), 3)); S.refresh(); },
  copyMeal: ({ meal }) => {
    const made = entriesOf(shift(S.date, -1)).filter(e => e.meal === +meal).map((e, i) => put('entries', { ...e, id: uid(), date: S.date, ts: Date.now() + i }));
    S.refresh();
    toast('Copiado', 'Deshacer', () => { made.forEach(e => del('entries', e.id)); S.refresh(); });
  },
});
