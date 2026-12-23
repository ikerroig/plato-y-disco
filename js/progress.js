// Progreso y ajustes.
import { $, esc, num, fmt, inp, day, shift, monday, toDate, dayName, on, ask, toast, sheet } from './ui.js';
import { all, put, del, kv, setKv, dump, restore } from './store.js';
import { NUT, totals, goals, DEFAULT_GOALS } from './food.js';
import { workouts, volume, exOf } from './gym.js';
import { chart, hbars } from './charts.js';

export const P = { refresh() {}, range: 7, allFoods: false };
const short = d => `${+d.slice(8)}/${+d.slice(5, 7)}`;

export function view() {
  const days = Array.from({ length: P.range }, (_, i) => shift(day(), i - P.range + 1)), g = goals(), byDay = new Map(days.map(d => [d, []])), list = [];
  for (const e of all('entries')) if (byDay.has(e.date)) { byDay.get(e.date).push(e); list.push(e); }
  const logged = [...byDay.values()].filter(l => l.length).length, { sum } = totals(list), avg = k => logged ? sum[k] / logged : 0;
  const foods = new Map();
  for (const e of list) { const k = e.productId + e.unit, f = foods.get(k) || { n: e.name, u: e.unit, q: 0, c: 0 }; f.q += e.qty; f.c += (e.per100.kcal || 0) * e.qty / 100; foods.set(k, f); }
  const fl = [...foods.values()].sort((a, b) => b.c - a.c), ws = workouts(), from = shift(day(), -6), mus = {}, used = new Map();
  ws.forEach(w => w.exercises.forEach(x => {
    used.set(x.exId, (used.get(x.exId) || 0) + 1);
    if (day(new Date(w.start)) >= from) mus[exOf(x.exId).muscle] = (mus[exOf(x.exId).muscle] || 0) + x.sets.filter(s => s.done && s.type !== 'W').length;
  }));
  const wt = all('weights').sort((a, b) => a.id < b.id ? -1 : 1);
  const html = `<header class="top"><div class="wrap"><h1>Progreso</h1>
      ${logged ? `<p style="margin-top:10px"><span class="big num">${fmt(avg('kcal'))}</span> <b>kcal de media al día</b></p><p class="mute">${logged} de ${P.range} días con comida apuntada</p>` : '<p style="margin-top:8px">Apunta comidas y entrenos y aquí verás cómo vas.</p>'}
      <div class="chips" style="margin-top:14px">${[7, 30, 90].map(n => `<button class="chip" data-do="range" data-n="${n}" aria-pressed="${n === P.range}" style="${n === P.range ? 'background:#17171c;color:#fff' : 'background:#fff'};border-color:#17171c">${n} días</button>`).join('')}</div></div></header>
    <div class="wrap">${logged ? `<section><h2>Calorías por día</h2><p class="sm mute">La línea discontinua es tu objetivo</p><div id="ch-k"></div>
      <div class="macros" style="margin-top:10px">${[['p', 'protein', 'Proteína'], ['c', 'carbs', 'Hidratos'], ['f', 'fat', 'Grasa']].map(([c, k, n]) => `<div class="macro"><span class="sm"><i class="dot ${c}"></i>${n}</span><b class="num">${fmt(avg(k))} g</b><span class="sm mute">al día, de ${fmt(g[k])}</span></div>`).join('')}</div></section>
    <section><h2>Cuánto has comido de cada cosa</h2><ul class="list" style="margin-top:8px">${fl.slice(0, P.allFoods ? 999 : 8).map(f => `<li class="item"><span class="grow"><span class="t">${esc(f.n)}</span><span class="sm mute">${fmt(f.c)} kcal en total</span></span><span class="v num">${f.q >= 1000 ? fmt(f.q / 1000, 2) + (f.u === 'ml' ? ' l' : ' kg') : fmt(f.q) + ' ' + esc(f.u)}</span></li>`).join('')}</ul>${fl.length > 8 && !P.allFoods ? `<button class="btn alt wide" data-do="allFoods">Ver los ${fl.length}</button>` : ''}</section>` : ''}
    <section><h2>Peso corporal</h2><form class="row" data-submit="weight" style="margin-top:10px"><input id="weight" name="kg" inputmode="decimal" autocomplete="off" placeholder="Peso de hoy en kg" aria-label="Peso de hoy en kg"><button class="btn">Apuntar</button></form>
      ${wt.length > 1 ? '<div id="ch-w" style="margin-top:12px"></div>' : ''}${wt.length ? `<button class="link" data-do="weights">Ver los ${wt.length} registros</button>` : ''}</section>
    ${ws.length ? `<section><h2>Volumen por semana</h2><p class="sm mute">Peso por repeticiones, sin calentamiento</p><div id="ch-v"></div></section>
    ${Object.keys(mus).length ? `<section><h2>Series por músculo, últimos 7 días</h2><div style="margin-top:8px">${hbars(Object.entries(mus).sort((a, b) => b[1] - a[1]), '')}</div></section>` : ''}
    <section><h2>Tus ejercicios</h2><ul class="list" style="margin-top:8px">${[...used].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([id, n]) => `<li><button class="item" data-do="exInfo" data-id="${esc(id)}"><span class="t grow">${esc(exOf(id).name)}</span><span class="mute num">${n} ${n > 1 ? 'sesiones' : 'sesión'}</span></button></li>`).join('')}</ul></section>` : ''}</div>`;
  return [html, () => {
    if (logged) chart($('#ch-k'), days.map(d => ({ label: P.range > 7 ? short(d) : 'DLMXJVS'[toDate(d).getDay()], long: dayName(d), y: byDay.get(d).length ? totals(byDay.get(d)).sum.kcal : null })), { unit: 'kcal', goal: g.kcal });
    if (wt.length > 1) chart($('#ch-w'), wt.slice(-60).map(w => ({ label: short(w.id), long: dayName(w.id), y: w.kg })), { type: 'line', unit: 'kg', dec: 1 });
    if (ws.length) { const m = monday(day()); chart($('#ch-v'), Array.from({ length: 8 }, (_, i) => { const a = shift(m, (i - 7) * 7), b = shift(a, 7); return { label: short(a), long: 'Semana del ' + short(a), y: ws.filter(w => { const d = day(new Date(w.start)); return d >= a && d < b; }).reduce((s, w) => s + volume(w), 0) }; }), { unit: 'kg' }); }
  }];
}

export function settings() {
  const g = goals(), b = kv('backup');
  return `<header class="top"><div class="wrap"><h1>Ajustes</h1></div></header><div class="wrap">
    <section><h2>Objetivos diarios</h2><p class="mute sm" style="margin:6px 0 14px">De serie vienen las ingestas de referencia de la UE para un adulto medio. Si entrenas, lo normal es que quieras más proteína: pon los tuyos.</p>
      <form class="stackv" data-submit="goals"><div class="grid2">${NUT.map(([k, n]) => `<label class="f">${({ satfat: 'Saturadas', sugars: 'Azúcares', carbs: 'Hidratos' })[k] || n}${k === 'kcal' ? '' : ' (g)'}<input id="g-${k}" name="${k}" inputmode="decimal" autocomplete="off" value="${inp(g[k])}"></label>`).join('')}</div><button class="btn wide">Guardar objetivos</button></form></section>
    <section><h2>Entreno</h2><div class="stackv" style="margin-top:10px"><label class="f">Descanso de los ejercicios nuevos<select id="rest0" data-ch="rest0">${[0, 60, 90, 120, 150, 180].map(s => `<option value="${s}" ${s === kv('rest0', 90) ? 'selected' : ''}>${s ? s + ' segundos' : 'Sin descanso'}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="awake" data-ch="awake" ${kv('awake', true) ? 'checked' : ''}>Mantener la pantalla encendida al entrenar</label></div></section>
    <section><h2>Copia de seguridad</h2><p style="margin:6px 0 14px">Todo se guarda solo en este dispositivo. Si borras los datos del navegador o cambias de móvil, se pierde salvo que tengas una copia. ${b ? `Última: ${esc(dayName(b))}.` : 'Aún no has hecho ninguna.'}</p>
      <div class="grid2"><button class="btn" data-do="export">Guardar copia</button><label class="btn alt">Restaurar<input id="restore" type="file" accept=".json,application/json" data-ch="import" hidden></label></div></section>
    <section class="sm mute"><p>Los productos envasados salen de <a href="https://es.openfoodfacts.org" target="_blank" rel="noopener" style="color:inherit">Open Food Facts</a>, bajo licencia ODbL. Al buscar o escanear solo se envía el código o el texto.</p></section></div>`;
}

on({
  range: ({ n }) => { P.range = +n; P.refresh(); },
  allFoods: () => { P.allFoods = true; P.refresh(); },
  weight: ({ kg }) => { const v = num(kg); if (!(v >= 20 && v <= 400)) return toast('Escribe el peso en kg, por ejemplo 72,5'); put('weights', { id: day(), kg: v }); P.refresh(); toast('Peso apuntado'); },
  weights: () => {
    const d = sheet('Peso corporal', '<div id="wl"></div>', { onclose: P.refresh });
    const draw = () => { $('#wl', d).innerHTML = `<ul class="list">${all('weights').sort((a, b) => a.id < b.id ? 1 : -1).map(w => `<li class="row"><span class="grow">${esc(dayName(w.id))}</span><b class="num">${fmt(w.kg, 1)} kg</b><button class="btn bad" data-w="${esc(w.id)}">Borrar</button></li>`).join('')}</ul>`; };
    d.addEventListener('click', e => { const id = e.target.dataset?.w; if (id) { const w = all('weights').find(x => x.id === id); del('weights', id); draw(); toast('Borrado', 'Deshacer', () => { put('weights', w); d.isConnected ? draw() : P.refresh(); }); } });
    draw();
  },
  goals: v => {
    const g = {};
    for (const k in DEFAULT_GOALS) { g[k] = num(v[k]); if (!(g[k] > 0)) return toast('Todos los objetivos tienen que ser mayores que cero'); }
    setKv('goals', g); toast('Objetivos guardados');
  },
  rest0: v => setKv('rest0', +v),
  awake: (_, __, i) => setKv('awake', i.checked),
  export: async () => {
    const f = new File([JSON.stringify(dump())], `plato-y-disco-${day()}.json`, { type: 'application/json' });
    try {
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
      setKv('backup', day()); P.refresh();
    } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido guardar la copia'); }
  },
  import: async (_, __, i) => {
    const f = i.files[0]; i.value = '';
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!await ask('Restaurar copia', 'Se sustituirá todo lo que hay ahora en este dispositivo por lo de la copia.', 'Restaurar')) return;
      await restore(j); P.refresh(); toast('Copia restaurada');
    } catch (e) { toast(e instanceof SyntaxError ? 'Ese archivo no es una copia válida' : e.message); }
  },
});
