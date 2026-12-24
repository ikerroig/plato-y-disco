// Rutinas, entreno en curso, historial y ejercicios.
import { $, esc, num, fmt, inp, day, shift, monday, dayName, clock, icon, sheet, closeAll, on, ask, toast, debounce } from './ui.js';
import { all, get, put, del, kv, setKv, uid } from './store.js';
import { BASE, MUSCLES, TEMPLATES } from './exercises-data.js';
import { chart } from './charts.js';

export const G = { refresh() {}, strip() {}, go() {} };
const byId = new Map(BASE.map(e => [e.id, e]));
export const exOf = id => get('exercises', id) || byId.get(id) || { id, name: 'Ejercicio eliminado', muscle: '', type: 'kg' };
const library = () => [...BASE, ...all('exercises')].sort((a, b) => a.name.localeCompare(b.name, 'es'));
const COLS = { kg: [['kg', 'kg'], ['reps', 'reps']], bw: [['kg', '+kg'], ['reps', 'reps']], t: [['sec', 'segundos']], c: [['km', 'km'], ['min', 'min']] };
const TYPES = { N: 'Normal', W: 'Calentamiento', D: 'Descendente', F: 'Al fallo' };
const LETTER = { W: 'C', D: 'D', F: 'F' };
const clone = o => JSON.parse(JSON.stringify(o));

// ---- Calculos ----
export const workouts = () => all('workouts').sort((a, b) => b.start - a.start);
const hard = ex => ex.sets.filter(s => s.done && s.type !== 'W'); // el calentamiento no cuenta en volumen ni records
export const volume = w => w.exercises.reduce((a, x) => a + (exOf(x.exId).type === 'kg' ? hard(x).reduce((b, s) => b + (s.kg || 0) * (s.reps || 0), 0) : 0), 0);
export const setCount = w => w.exercises.reduce((a, x) => a + hard(x).length, 0);
// Epley. A partir de 12 repeticiones la estimacion deja de ser fiable y no se usa.
const e1rm = s => s.kg > 0 && s.reps > 0 && s.reps <= 12 ? (s.reps === 1 ? s.kg : s.kg * (1 + s.reps / 30)) : 0;
const METRICS = {
  kg: [['e1', '1RM estimado', 'kg', e1rm], ['mx', 'Peso máximo', 'kg', s => s.reps > 0 ? s.kg || 0 : 0]],
  bw: [['rp', 'Repeticiones', 'reps', s => s.reps || 0], ['mx', 'Lastre máximo', 'kg', s => s.reps > 0 ? s.kg || 0 : 0]],
  t: [['t', 'Tiempo', 's', s => s.sec || 0]], c: [['km', 'Distancia', 'km', s => s.km || 0], ['mi', 'Duración', 'min', s => s.min || 0]],
};
function best(exId, list) {
  const m = METRICS[exOf(exId).type], sets = list.flatMap(w => w.exercises.filter(x => x.exId === exId).flatMap(hard));
  return m.map(([k, n, u, f]) => ({ k, n, u, v: Math.max(0, ...sets.map(f)) }));
}
function previous(exId, before = Infinity) {
  for (const w of workouts()) if (w.start < before) { const s = w.exercises.filter(x => x.exId === exId).flatMap(x => x.sets.filter(s => s.done)); if (s.length) return s; }
  return [];
}
const setText = (s, type) => type === 't' ? `${fmt(s.sec)} s` : type === 'c' ? [s.km ? fmt(s.km, 2) + ' km' : '', s.min ? fmt(s.min, 1) + ' min' : ''].filter(Boolean).join(' · ') : type === 'bw' ? `${s.kg ? '+' + fmt(s.kg, 2) + ' kg × ' : ''}${fmt(s.reps)}` : `${fmt(s.kg, 2)} kg × ${fmt(s.reps)}`;

// ---- Entreno en curso ----
export const live = () => kv('active');
const saveLive = () => setKv('active', ctx.live.doc);
const ctx = { live: { mode: 'live', get doc() { return live(); }, save: () => saveLive(), draw: () => G.refresh() } };
const ctxOf = b => ctx[b.closest('[data-ctx]').dataset.ctx];

let lock;
async function awake() { // evita que se apague la pantalla: con ella apagada el aviso de descanso no suena
  try { if (live() && kv('awake', true) && document.visibilityState === 'visible' && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen'); } catch { /* sin bateria o sin soporte */ }
}
document.addEventListener('visibilitychange', awake);
export const boot = awake;

// Doble progresion: si la ultima vez en esta rutina salieron todas las series con las repeticiones
// previstas, propone subir. Solo propone: no se rellena nada hasta tocar "Usar".
const STEP = 2.5, stepOf = id => kv('steps', {})[id] ?? STEP;
function suggest(x, routineId, before = Infinity) {
  x.sets.forEach(s => delete s.tip);
  const step = stepOf(x.exId), w = routineId && step > 0 && exOf(x.exId).type === 'kg' && workouts().find(w => w.start < before && w.routineId === routineId && w.exercises.some(y => y.exId === x.exId));
  if (!w) return x;
  const last = w.exercises.filter(y => y.exId === x.exId).flatMap(hard), plan = x.sets.filter(s => s.type !== 'W');
  if (plan.length && plan.every((s, i) => s.goal?.reps > 0 && last[i]?.kg > 0 && last[i].reps >= s.goal.reps)) plan.forEach((s, i) => { if (s.type !== 'D') s.tip = last[i].kg + step; });
  return x;
}
const openTips = x => x.sets.filter(s => s.tip && !s.done && s.kg == null);
function tipHtml(x) {
  const l = [...new Set(openTips(x).map(s => s.tip))];
  return l.length ? `<div class="tipup"><span class="grow">La última vez lo completaste todo. <b>Prueba con ${l.length > 1 ? `+${fmt(stepOf(x.exId), 2)}` : fmt(l[0], 2)} kg</b></span><button class="btn" data-do="useTip">Usar</button></div>` : '';
}

async function start(r) {
  if (live()) { toast('Ya tienes un entreno en curso'); return G.go('gym'); }
  setKv('active', {
    id: uid(), routineId: r?.id ?? null, name: r?.name ?? 'Entreno', start: Date.now(),
    exercises: (r?.exercises ?? []).map(x => suggest({ exId: x.exId, rest: x.rest, note: x.note || '', sets: x.sets.map(({ type, ...t }) => ({ type, goal: t, done: false })) }, r.id)),
  });
  awake(); G.refresh();
}

let audio;
function beep() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  for (const [t, f] of [[0, 880], [.2, 880], [.4, 1320]]) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(.25, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .18);
    o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .2);
  }
}
const setRest = r => { setKv('rest', r); G.strip(); };
export function stripHtml(onGym) { // descanso por hora de fin y no por cuenta atras: sobrevive a recargas
  const w = live(), r = kv('rest');
  if (!w) return '';
  if (r) return `<div class="strip"><div class="bar" id="restbar"></div><div class="in"><span class="sm">Descanso</span><span class="clock num" id="restclock"></span><button data-do="rest" data-n="-15">−15</button><button data-do="rest" data-n="15">+15</button><button data-do="rest" data-n="0">Saltar</button></div></div>`;
  return onGym ? '' : `<button class="strip" data-do="toGym"><span class="in"><b class="grow" style="text-align:left">${esc(w.name)} en curso</b><span class="num" data-elapsed></span></span></button>`;
}
export function tick() {
  const w = live(), r = kv('rest');
  if (!w) return;
  document.querySelectorAll('[data-elapsed]').forEach(e => e.textContent = clock((Date.now() - w.start) / 1000));
  if (!r) return;
  const left = (r.end - Date.now()) / 1000;
  if (left <= 0) { setRest(null); if (left > -5) { beep(); toast('Descanso terminado'); } return; }
  if ($('#restclock')) { $('#restclock').textContent = clock(Math.ceil(left)); $('#restbar').style.width = Math.min(100, left / r.total * 100) + '%'; }
}

// Un mismo editor de series para el entreno en curso, las rutinas y los entrenos pasados.
function docHtml(c) {
  const w = c.doc;
  return w.exercises.map((x, i) => {
    const e = exOf(x.exId), cols = COLS[e.type], prev = c.mode === 'routine' ? [] : previous(x.exId, c.mode === 'past' ? w.start : Infinity);
    let n = 0;
    return `<div class="ex" data-i="${i}"><div class="row"><h3 class="grow"><button class="link" style="text-align:left;padding:4px 0" data-do="exInfo" data-id="${esc(e.id)}">${esc(e.name)}</button></h3><button class="ico" data-do="exMenu" aria-label="Opciones de ${esc(e.name)}">${icon('dots')}</button></div>
      ${x.note || x.noteOpen ? `<input data-in="exNote" value="${esc(x.note)}" placeholder="Nota" aria-label="Nota de ${esc(e.name)}" maxlength="300">` : ''}
      ${c.mode === 'past' ? '' : `<p class="sm mute">${x.rest ? `Descanso ${clock(x.rest)}` : 'Sin descanso automático'}</p>`}
      ${c.mode === 'live' ? tipHtml(x) : ''}
      <table class="sets"><thead><tr><th class="n">Serie</th>${c.mode === 'routine' ? '' : '<th>Anterior</th>'}${cols.map(k => `<th>${k[1]}</th>`).join('')}${c.mode === 'live' ? '<th class="ok">Hecha</th>' : ''}</tr></thead><tbody>
      ${x.sets.map((s, j) => `<tr data-j="${j}" class="${c.mode === 'live' && s.done ? 'done' : ''}"><td><button class="setn" data-do="setMenu" aria-label="Tipo de serie">${LETTER[s.type] || ++n}</button></td>
        ${c.mode === 'routine' ? '' : `<td class="pv num">${prev[j] ? esc(setText(prev[j], e.type)) : '–'}</td>`}
        ${cols.map(([k, l]) => `<td><input data-in="setVal" data-k="${k}" inputmode="decimal" autocomplete="off" value="${inp(s[k])}" placeholder="${inp(prev[j]?.[k] ?? s.goal?.[k])}" aria-label="${l}, serie ${j + 1} de ${esc(e.name)}"></td>`).join('')}
        ${c.mode === 'live' ? `<td><button class="tick" data-do="setDone" aria-pressed="${!!s.done}" aria-label="Serie ${j + 1} hecha">${icon('check')}</button></td>` : ''}</tr>`).join('')}</tbody></table>
      <button class="btn alt wide" style="margin-top:8px" data-do="addSet">Añadir serie</button></div>`;
  }).join('');
}
const at = b => { const c = ctxOf(b), i = +b.closest('[data-i]').dataset.i, j = b.closest('[data-j]')?.dataset.j; return { c, i, j: +j, x: c.doc.exercises[i], s: j == null ? null : c.doc.exercises[i].sets[+j] }; };
const commit = c => { c.save(); c.draw(); };
const saveSoon = debounce(() => live() && saveLive(), 250);
addEventListener('pagehide', () => live() && saveLive());

function toggleDone(b) {
  const { c, x, s, j } = at(b), type = exOf(x.exId).type;
  if (s.done) { s.done = false; return commit(c); }
  const p = previous(x.exId)[j] || {};
  for (const [k] of COLS[type]) s[k] ??= p[k] ?? s.goal?.[k] ?? null; // vacio = repetir lo de la ultima vez
  const ok = type === 't' ? s.sec > 0 : type === 'c' ? s.km > 0 || s.min > 0 : s.reps > 0 && (type === 'bw' || s.kg != null);
  if (!ok) { c.draw(); return toast(type === 'kg' ? 'Pon el peso y las repeticiones' : 'Rellena la serie antes de marcarla'); }
  s.done = true;
  if (!audio) try { audio = new AudioContext(); } catch { /* sin audio */ }
  audio?.resume?.(); // iOS solo deja sonar si el audio se activa dentro de un toque
  if (x.rest) setKv('rest', { end: Date.now() + x.rest * 1000, total: x.rest });
  commit(c); G.strip();
}

async function finish() {
  const w = clone(live()), all_ = w.exercises.flatMap(x => x.sets), pend = all_.filter(s => !s.done).length;
  if (pend === all_.length) { if (await ask('Entreno vacío', 'No has marcado ninguna serie. ¿Quieres descartarlo?', 'Descartar')) endLive(); return; }
  if (pend && !await ask('Terminar entreno', `Hay ${pend} ${pend > 1 ? 'series' : 'serie'} sin marcar y no se guardar${pend > 1 ? 'án' : 'á'}.`, 'Terminar', false)) return;
  if (!live()) return;
  const r = w.routineId && get('routines', w.routineId);
  const shape = o => JSON.stringify(o.exercises.map(x => [x.exId, x.rest, x.sets.map(s => s.type)]));
  const changed = r && shape(r) !== shape(w);
  const next = r && { ...r, exercises: w.exercises.map(x => ({ exId: x.exId, rest: x.rest, note: x.note, sets: x.sets.map(s => ({ type: s.type, ...s.goal, ...Object.fromEntries(['kg', 'reps', 'sec', 'km', 'min'].filter(k => s[k] != null).map(k => [k, s[k]])) })) })) };
  const old = workouts();
  w.end = Date.now();
  w.exercises = w.exercises.map(({ noteOpen, ...x }) => ({ ...x, sets: x.sets.filter(s => s.done).map(({ goal, tip, ...s }) => s) })).filter(x => x.sets.length);
  put('workouts', w);
  endLive();
  const prs = [...new Set(w.exercises.map(x => x.exId))].flatMap(id => { const a = best(id, old), b = best(id, [w]); return b.filter((m, i) => a[i].v > 0 && m.v > a[i].v + 1e-9).map((m) => [exOf(id).name, m, a.find(q => q.k === m.k).v]); });
  const d = sheet('Entreno guardado', `<div class="macros">${stats(w)}</div>
    ${prs.length ? `<div><h3>Récords de hoy</h3><ul class="list">${prs.map(([n, m, o]) => `<li class="item"><span class="grow"><span class="t">${esc(n)}</span><span class="sm mute">${m.n}, antes ${fmt(o, 1)} ${m.u}</span></span><span class="v num">${fmt(m.v, 1)} ${m.u}</span></li>`).join('')}</ul></div>` : ''}
    ${changed ? `<div class="warn">Has cambiado ejercicios o series respecto a la rutina «${esc(r.name)}».</div><button class="btn alt wide" id="upd">Actualizar la rutina</button>` : ''}
    <button class="btn wide" data-do="close">Listo</button>`);
  if (changed) $('#upd', d).onclick = () => { put('routines', next); d.close(); G.refresh(); toast('Rutina actualizada'); };
}
function endLive() { setKv('rest', null); setKv('active', null); lock?.release?.(); lock = null; G.refresh(); }
const stats = w => [['Duración', clock((w.end - w.start) / 1000)], ['Volumen', fmt(volume(w)) + ' kg'], ['Series', setCount(w)]].map(([n, v]) => `<div class="macro"><span class="sm">${n}</span><b class="num">${v}</b></div>`).join('');

// ---- Vistas ----
export function view() {
  const w = live();
  if (w) return `<div data-ctx="live"><header class="top"><div class="wrap"><div class="row"><h1 class="grow">${esc(w.name)}</h1><button class="btn" data-do="finish">Terminar</button></div>
      <div class="row" style="margin-top:6px"><span class="num" style="font-size:22px;font-weight:700" data-elapsed></span><span class="grow"></span><button class="link" data-do="rename">Cambiar nombre</button></div></div></header>
    <div class="wrap">${docHtml(ctx.live)}${w.exercises.length ? '' : '<div class="empty" style="margin-top:24px"><h3>Sin ejercicios todavía</h3><p>Añade el primero y ve marcando las series según las hagas.</p></div>'}
      <div class="stackv" style="margin-top:28px"><button class="btn wide" data-do="addEx">Añadir ejercicio</button><button class="btn bad wide" data-do="discard">Descartar entreno</button></div></div></div>`;
  const list = workouts(), m = monday(day()), week = list.filter(x => day(new Date(x.start)) >= m), on_ = new Set(week.map(x => day(new Date(x.start)))), rs = all('routines').sort((a, b) => a.ts - b.ts);
  return `<header class="top"><div class="wrap"><h1>${week.length ? `${week.length} entreno${week.length > 1 ? 's' : ''} esta semana` : 'Semana por estrenar'}</h1>
      <div class="days" style="margin:20px 0">${[...'LMXJVSD'].map((l, i) => { const d = shift(m, i); return `<span class="${on_.has(d) ? 'on' : ''} ${d === day() ? 'now' : ''}"><i></i>${l}</span>`; }).join('')}</div>
      <button class="btn wide" data-do="startEmpty">Empezar entreno libre</button></div></header>
    <div class="wrap"><section><div class="row"><h2 class="grow">Rutinas</h2><button class="link" data-do="newRoutine">Nueva</button></div>
      <div class="stackv">${rs.map(r => `<div class="card"><div class="row"><h3 class="grow">${esc(r.name)}</h3><button class="ico" data-do="routineMenu" data-id="${esc(r.id)}" aria-label="Opciones de ${esc(r.name)}">${icon('dots')}</button></div><p class="sm mute">${esc(r.exercises.map(x => exOf(x.exId).name).join(', '))}</p><button class="btn wide" data-do="startRoutine" data-id="${esc(r.id)}">Empezar</button></div>`).join('')
        || `<div class="empty"><h3>Crea tu primera rutina</h3><p>O parte de una división empuje, tirón y pierna y cámbiala a tu gusto.</p><button class="btn" data-do="templates">Añadir las tres de ejemplo</button></div>`}</div></section>
    <section><div class="row"><h2 class="grow">Historial</h2><button class="link" data-do="library">Ejercicios</button></div>
      ${list.length ? `<ul class="list">${list.slice(0, G.more || 20).map(x => `<li><button class="item" data-do="openW" data-id="${esc(x.id)}"><span class="grow"><span class="t">${esc(x.name)}</span><span class="sm mute">${esc(dayName(day(new Date(x.start))))} · ${clock((x.end - x.start) / 1000)} · ${setCount(x)} series</span></span><span class="v num">${fmt(volume(x))} kg</span></button></li>`).join('')}</ul>${list.length > (G.more || 20) ? '<button class="btn alt wide" data-do="moreW">Ver más</button>' : ''}` : '<p class="mute">Aquí saldrán los entrenos que termines.</p>'}</section></div>`;
}

function openWorkout(id) {
  const w = get('workouts', id);
  sheet(w.name, `<p class="mute">${esc(dayName(day(new Date(w.start))))}, ${new Date(w.start).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</p><div class="macros">${stats(w)}</div>
    ${w.exercises.map(x => { const e = exOf(x.exId); let n = 0; return `<div><h3>${esc(e.name)}</h3>${x.note ? `<p class="sm mute">${esc(x.note)}</p>` : ''}<ul class="list">${x.sets.map(s => `<li class="row" style="padding:7px 0"><span class="mute" style="width:2em">${LETTER[s.type] || ++n}</span><b class="num">${esc(setText(s, e.type))}</b></li>`).join('')}</ul></div>`; }).join('')}
    <div class="grid2"><button class="btn alt" data-do="editW" data-id="${esc(id)}">Editar</button><button class="btn alt" data-do="asRoutine" data-id="${esc(id)}">Guardar como rutina</button></div><button class="btn bad wide" data-do="delW" data-id="${esc(id)}">Eliminar entreno</button>`, { full: true });
}

function editor(mode, doc, title, save) {
  const start0 = JSON.stringify(doc);
  let ok = false;
  const d = sheet(title, `<label class="f">Nombre<input id="docname" maxlength="60" autocomplete="off" value="${esc(doc.name)}"></label><div data-ctx="edit"><div id="docbody"></div><button class="btn alt wide" style="margin-top:20px" data-do="addEx">Añadir ejercicio</button></div><div class="foot"><button class="btn wide" id="docsave">Guardar</button></div>`, {
    full: true, onclose: () => { delete ctx.edit; if (!ok && JSON.stringify(doc) !== start0) toast('Cambios descartados', 'Recuperar', () => editor(mode, doc, title, save)); },
  });
  ctx.edit = { mode, doc, save() {}, draw: () => { $('#docbody', d).innerHTML = docHtml(ctx.edit); } };
  ctx.edit.draw();
  $('#docname', d).oninput = e => doc.name = e.target.value;
  $('#docsave', d).onclick = () => {
    doc.name = doc.name.trim();
    if (!doc.name) return toast('Ponle un nombre');
    if (!doc.exercises.length) return toast('Añade al menos un ejercicio');
    doc.exercises.forEach(x => delete x.noteOpen);
    if (save(doc) === false) return;
    ok = true; closeAll(); G.refresh(); toast('Guardado');
  };
}
const saveRoutine = r => { put('routines', r); };

function picker(done, multi = true) {
  const sel = new Set();
  let q = '', m = '';
  const d = sheet(multi ? 'Añadir ejercicios' : 'Cambiar ejercicio', `<input id="exq" type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" autocomplete="off"><div class="chips scrollx" id="exm">${['', ...MUSCLES].map(x => `<button class="chip" data-m="${esc(x)}" aria-pressed="${!x}">${x || 'Todos'}</button>`).join('')}</div><div id="exl"></div><button class="btn alt wide" id="exnew">Crear ejercicio</button>${multi ? '<div class="foot"><button class="btn wide" id="exok" disabled>Añadir</button></div>' : ''}`, { full: true });
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const draw = () => {
    const l = library().filter(e => (!m || e.muscle === m) && plain(q).split(/\s+/).every(w => plain(e.name).includes(w)));
    $('#exl', d).innerHTML = l.length ? `<ul class="list">${l.map(e => `<li><button class="item" data-x="${esc(e.id)}" aria-pressed="${sel.has(e.id)}"><span class="grow"><span class="t">${esc(e.name)}</span><span class="sm mute">${esc(e.muscle)}</span></span>${sel.has(e.id) ? icon('check').replace('<svg', '<svg width="26"') : ''}</button></li>`).join('')}</ul>` : '<p class="mute">No hay ninguno con ese nombre. Puedes crearlo.</p>';
    if (multi) { const b = $('#exok', d); b.disabled = !sel.size; b.textContent = sel.size ? `Añadir (${sel.size})` : 'Añadir'; }
  };
  $('#exq', d).oninput = e => { q = e.target.value; draw(); };
  $('#exm', d).onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; m = b.dataset.m; d.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); };
  $('#exl', d).onclick = e => { const id = e.target.closest('[data-x]')?.dataset.x; if (!id) return; if (!multi) { d.close(); return done([id]); } sel.has(id) ? sel.delete(id) : sel.add(id); draw(); };
  $('#exnew', d).onclick = () => newExercise(q, id => { if (!multi) { d.close(); return done([id]); } sel.add(id); draw(); });
  if (multi) $('#exok', d).onclick = () => { d.close(); done([...sel]); };
  draw();
}
function newExercise(name, done) {
  const d = sheet('Nuevo ejercicio', `<form class="stackv"><label class="f">Nombre<input id="nx-name" name="name" required maxlength="60" autocomplete="off" value="${esc(name)}"></label>
    <label class="f">Músculo principal<select id="nx-muscle" name="muscle">${MUSCLES.map(m => `<option>${m}</option>`).join('')}</select></label>
    <label class="f">Qué se apunta<select id="nx-type" name="type"><option value="kg">Peso y repeticiones</option><option value="bw">Peso corporal, con lastre opcional</option><option value="t">Tiempo</option><option value="c">Distancia y tiempo</option></select></label><button class="btn wide">Crear</button></form>`);
  $('form', d).onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target)); v.name = v.name.trim();
    if (!v.name) return;
    const same = library().find(x => x.name.toLowerCase() === v.name.toLowerCase());
    if (same) toast('Ya existía, uso ese');
    const id = same?.id ?? put('exercises', { ...v, id: 'u:' + uid() }).id;
    d.close(); done(id);
  };
}
const blank = exId => ({ exId, rest: kv('rest0', 90), note: '', sets: [{ type: 'N' }, { type: 'N' }, { type: 'N' }] });

export function exInfo(id) {
  const e = exOf(id), list = workouts().filter(w => w.exercises.some(x => x.exId === id && hard(x).length)), [k0] = METRICS[e.type];
  const recs = best(id, list);
  const d = sheet(e.name, `<p class="mute">${esc(e.muscle)}</p>${list.length ? `<div class="macros">${recs.map(r => `<div class="macro"><span class="sm">${r.n}</span><b class="num">${r.v ? fmt(r.v, 1) + ' ' + r.u : '–'}</b></div>`).join('')}<div class="macro"><span class="sm">Sesiones</span><b class="num">${list.length}</b></div></div>
    <div><h3>${k0[1]} por sesión</h3><div id="exchart"></div></div>
    <div><h3>Últimas sesiones</h3><ul class="list">${list.slice(0, 10).map(w => `<li style="padding:10px 0"><b>${esc(dayName(day(new Date(w.start))))}</b><br><span class="num">${w.exercises.filter(x => x.exId === id).flatMap(x => x.sets).map(s => (s.type === 'W' ? 'C ' : '') + esc(setText(s, e.type))).join(', ')}</span></li>`).join('')}</ul></div>` : '<p>Aún no has hecho este ejercicio. Cuando guardes un entreno verás aquí tus marcas y la evolución.</p>'}`, { full: true });
  const pts = list.slice(0, 30).reverse().map(w => { const dt = day(new Date(w.start)); return { label: `${+dt.slice(8)}/${+dt.slice(5, 7)}`, long: dayName(dt), y: best(id, [w])[0].v }; }).filter(p => p.y);
  if ($('#exchart', d)) pts.length ? chart($('#exchart', d), pts, { type: 'line', unit: k0[2], dec: 1 }) : $('#exchart', d).innerHTML = '<p class="mute">Se calcula con series de 12 repeticiones o menos.</p>';
}

const menu = (title, items) => {
  const d = sheet(title, `<ul class="list">${items.map(([n], i) => `<li><button class="item" data-mi="${i}"><b>${esc(n)}</b></button></li>`).join('')}</ul>`);
  d.querySelectorAll('[data-mi]').forEach(b => b.onclick = () => { d.close(); items[+b.dataset.mi][1](); });
};
function restSheet(c, x) {
  const d = sheet('Descanso entre series', `<div class="chips">${[0, 30, 45, 60, 90, 120, 150, 180, 240, 300].map(s => `<button class="chip" data-r="${s}" aria-pressed="${s === x.rest}">${s ? clock(s) : 'Sin descanso'}</button>`).join('')}</div>`);
  d.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { x.rest = +b.dataset.r; d.close(); commit(c); });
}

function stepSheet(c, x) {
  const d = sheet('Subida de peso', `<p class="mute">Cuánto te propongo subir en ${esc(exOf(x.exId).name)} cuando completas todas las series.</p><div class="chips">${[0, 1, 1.25, 2, 2.5, 5, 10].map(s => `<button class="chip" data-s="${s}" aria-pressed="${s === stepOf(x.exId)}">${s ? fmt(s, 2) + ' kg' : 'No proponer'}</button>`).join('')}</div>`);
  d.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { setKv('steps', { ...kv('steps', {}), [x.exId]: +b.dataset.s }); if (c.mode === 'live') suggest(x, c.doc.routineId, c.doc.start); d.close(); commit(c); });
}

on({
  toGym: () => G.go('gym'),
  startEmpty: () => start(),
  startRoutine: ({ id }) => start(get('routines', id)),
  finish, exInfo: ({ id }) => exInfo(id),
  discard: async () => { if (await ask('Descartar entreno', 'Se perderá todo lo apuntado en este entreno.', 'Descartar')) endLive(); },
  rename: () => { const w = live(), d = sheet('Nombre del entreno', `<form class="stackv"><input id="wname" maxlength="60" aria-label="Nombre" value="${esc(w.name)}"><button class="btn wide">Guardar</button></form>`); $('form', d).onsubmit = e => { e.preventDefault(); w.name = $('#wname', d).value.trim() || w.name; d.close(); commit(ctx.live); }; },
  rest: ({ n }) => { const r = kv('rest'); if (!r) return; if (n === '0') return setRest(null); const end = r.end + n * 1000; setRest(end <= Date.now() ? null : { end, total: Math.max(r.total, (end - Date.now()) / 1000) }); tick(); },
  setVal: (v, { k }, i) => { const { c, s } = at(i); s[k] = num(v); if (c.mode === 'live') saveSoon(); },
  exNote: (v, _, i) => { const { c, x } = at(i); x.note = v; if (c.mode === 'live') saveSoon(); },
  setDone: (_, b) => toggleDone(b),
  useTip: (_, b) => { const { c, x } = at(b); openTips(x).forEach(s => { s.kg = s.tip; }); commit(c); },
  addSet: (_, b) => { const { c, x } = at(b), l = x.sets.at(-1), s = { type: l && l.type !== 'W' ? l.type : 'N' }; if (c.mode === 'live') { s.done = false; s.goal = l ? { ...l.goal, ...Object.fromEntries(['kg', 'reps', 'sec', 'km', 'min'].filter(k => l[k] != null).map(k => [k, l[k]])) } : {}; } else if (l) Object.assign(s, { ...l, type: s.type }); x.sets.push(s); commit(c); },
  setMenu: (_, b) => { const { c, x, s, j } = at(b); menu('Serie ' + (j + 1), [...Object.entries(TYPES).map(([t, n]) => [n + (s.type === t ? ' (actual)' : ''), () => { s.type = t; commit(c); }]), ['Eliminar serie', () => { x.sets.splice(j, 1); commit(c); toast('Serie eliminada', 'Deshacer', () => { x.sets.splice(j, 0, s); commit(c); }); }]]); },
  exMenu: (_, b) => {
    const { c, i, x } = at(b), l = c.doc.exercises, mv = n => () => { l.splice(i, 1); l.splice(i + n, 0, x); commit(c); };
    menu(exOf(x.exId).name, [
      ...(c.mode === 'past' ? [] : [['Cambiar descanso', () => restSheet(c, x)], ...(exOf(x.exId).type === 'kg' ? [['Cambiar subida de peso', () => stepSheet(c, x)]] : [])]), ['Añadir nota', () => { x.noteOpen = true; commit(c); }],
      ...(i ? [['Subir', mv(-1)]] : []), ...(i < l.length - 1 ? [['Bajar', mv(1)]] : []),
      ['Cambiar por otro ejercicio', () => picker(([id]) => { if (exOf(id).type !== exOf(x.exId).type) x.sets = x.sets.map(s => ({ type: s.type, done: false })); else if (c.mode === 'live') x.sets.forEach(s => { if (!s.done) s.goal = {}; }); x.exId = id; x.sets.forEach(s => delete s.tip); commit(c); }, false)],
      ['Quitar ejercicio', () => { l.splice(i, 1); commit(c); toast('Ejercicio quitado', 'Deshacer', () => { l.splice(i, 0, x); commit(c); }); }],
    ]);
  },
  addEx: (_, b) => { const c = ctxOf(b); picker(ids => { ids.forEach(id => c.doc.exercises.push(blank(id))); commit(c); }); },
  newRoutine: () => editor('routine', { id: uid(), ts: Date.now(), name: '', exercises: [] }, 'Nueva rutina', saveRoutine),
  templates: () => { TEMPLATES.forEach((t, i) => put('routines', { id: uid(), ts: Date.now() + i, name: t.name, exercises: t.ex.map(e => ({ exId: 'b:' + e.n, rest: e.rest, note: '', sets: Array.from({ length: e.sets }, () => ({ type: 'N', reps: e.reps })) })) })); G.refresh(); },
  routineMenu: ({ id }) => { const r = get('routines', id); menu(r.name, [
    ['Editar', () => editor('routine', clone(r), 'Editar rutina', saveRoutine)],
    ['Duplicar', () => { put('routines', { ...clone(r), id: uid(), ts: Date.now(), name: r.name + ' (copia)' }); G.refresh(); }],
    ['Eliminar', () => { del('routines', id); G.refresh(); toast('Rutina eliminada', 'Deshacer', () => { put('routines', r); G.refresh(); }); }]]); },
  library: () => picker(([id]) => exInfo(id), false),
  moreW: () => { G.more = (G.more || 20) + 30; G.refresh(); },
  openW: ({ id }) => openWorkout(id),
  delW: ({ id }) => { const w = get('workouts', id); del('workouts', id); closeAll(); G.refresh(); toast('Entreno eliminado', 'Deshacer', () => { put('workouts', w); G.refresh(); }); },
  editW: ({ id }) => { closeAll(); editor('past', clone(get('workouts', id)), 'Editar entreno', w => {
    w.exercises = w.exercises.map(x => ({ ...x, sets: x.sets.filter(s => COLS[exOf(x.exId).type].some(([k]) => s[k] > 0)).map(s => ({ ...s, done: true })) })).filter(x => x.sets.length);
    if (!w.exercises.length) { toast('No queda ninguna serie con datos'); return false; }
    put('workouts', w); }); },
  asRoutine: ({ id }) => { const w = get('workouts', id); closeAll(); editor('routine', { id: uid(), ts: Date.now(), name: w.name, exercises: clone(w.exercises).map(x => ({ exId: x.exId, rest: x.rest, note: x.note, sets: x.sets.map(({ done, ...s }) => s) })) }, 'Nueva rutina', saveRoutine); },
});
