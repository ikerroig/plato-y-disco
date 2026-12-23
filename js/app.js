// Arranque y navegacion entre las cuatro secciones.
import { $, esc, toast, day } from './ui.js';
import { open } from './store.js';
import * as food from './food.js';
import * as gym from './gym.js';
import * as prog from './progress.js';

const VIEWS = { hoy: () => [food.view()], gym: () => [gym.view()], progreso: () => prog.view(), ajustes: () => [prog.settings()] };
const tab = () => VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'hoy';

function strip() { $('#strip').innerHTML = gym.stripHtml(tab() === 'gym'); gym.tick(); }
function render() {
  const [html, after] = VIEWS[tab()]();
  $('#view').innerHTML = html;
  document.querySelectorAll('#tabs a').forEach(a => a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  strip(); after?.();
}
food.S.refresh = gym.G.refresh = prog.P.refresh = render;
gym.G.strip = strip;
gym.G.go = t => { location.hash === '#' + t ? render() : location.hash = t; };
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

// Si la app se queda abierta y cambia el dia, "hoy" tiene que avanzar.
let today = day();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && day() !== today) { if (food.S.date === today) food.S.date = day(); today = day(); if (!$('dialog[open]')) render(); }
});

try {
  await open(e => toast(e?.name === 'QuotaExceededError' ? 'No queda espacio en el dispositivo: no se ha guardado' : 'No se ha podido guardar el último cambio'));
  render(); gym.boot(); setInterval(gym.tick, 500);
} catch (e) {
  $('#view').innerHTML = `<div class="wrap"><section><h1>No se puede abrir el almacenamiento</h1><p>Si estás en modo privado, prueba en una ventana normal. (${esc(e.message)})</p></section></div>`;
}

if ('serviceWorker' in navigator && isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => had && toast('Hay una versión nueva', 'Actualizar', () => location.reload()));
}
