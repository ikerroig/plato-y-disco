// Graficas en SVG dibujadas al ancho real del contenedor; al tocar una marca se lee su valor.
import { esc, fmt } from './ui.js';
const H = 190, B = 160, T = 22;
const nice = m => { const p = 10 ** Math.floor(Math.log10(m || 1)); return [1, 1.5, 2, 3, 4, 5, 7.5, 10].map(x => x * p).find(x => x >= m); };

export function chart(el, data, { type = 'bar', unit = '', goal, dec = 0, color = 'var(--brand)' } = {}) {
  el.innerHTML = '<p class="tip num" aria-live="polite"></p><svg class="chart" role="img"></svg>';
  const [tip, svg] = el.children, last = data.findLastIndex(d => d.y != null);
  svg.setAttribute('aria-label', data.filter(d => d.y != null).map(d => `${d.long || d.label}: ${fmt(d.y, dec)} ${unit}`).join('; '));
  let sel = last;
  const draw = () => {
    const w = svg.clientWidth, ys = data.map(d => d.y).filter(y => y != null);
    if (!w || !ys.length) return;
    let lo = 0, hi = nice(Math.max(...ys, goal || 0));
    if (type === 'line') { const a = Math.min(...ys), b = Math.max(...ys), pad = Math.max((b - a) * .15, b * .01, .5); lo = Math.max(0, a - pad); hi = b + pad; }
    const L = 52, W = w - L - 8, st = W / data.length, y = v => B - (v - lo) / (hi - lo) * (B - T), x = i => L + st * (i + .5), bw = Math.min(26, Math.max(3, st - 2));
    const every = Math.ceil(data.length / Math.max(2, Math.floor(W / (data[0].label.length > 2 ? 52 : 26))));
    let s = [lo, (lo + hi) / 2, hi].map(v => `<line class="g" x1="${L}" x2="${w}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v, hi - lo < 10 ? 1 : 0)}</text>`).join('');
    if (type === 'bar') s += data.map((d, i) => { if (!d.y) return ''; const h = B - y(d.y), r = Math.min(4, h, bw / 2), X = x(i) - bw / 2; return `<path d="M${X} ${B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="${color}" stroke="none" opacity="${i === sel ? 1 : .55}"/>`; }).join('');
    else {
      const p = data.map((d, i) => [x(i), y(d.y)]);
      s += `<path d="M${p.map(q => q.join(' ')).join('L')}" stroke="${color}" stroke-width="2"/><circle cx="${p[sel][0]}" cy="${p[sel][1]}" r="5" fill="${color}" stroke="var(--bg)" stroke-width="2"/>`;
    }
    if (goal) s += `<line class="goal" x1="${L}" x2="${w}" y1="${y(goal)}" y2="${y(goal)}"/>`;
    s += data.map((d, i) => (data.length - 1 - i) % every ? '' : `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(d.label)}</text>`).join('');
    svg.innerHTML = s;
    const d = data[sel];
    tip.textContent = d ? `${d.long || d.label}: ${d.y == null ? 'sin datos' : fmt(d.y, dec) + ' ' + unit}` : '';
    svg.onpointermove = svg.onpointerdown = e => {
      const i = Math.max(0, Math.min(data.length - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left - L) / st)));
      if (i !== sel) { sel = i; draw(); }
    };
  };
  const ro = new ResizeObserver(() => svg.isConnected ? draw() : ro.disconnect());
  ro.observe(svg);
}
export const hbars = (list, unit, dec = 0) => {
  const m = Math.max(...list.map(x => x[1]), 1);
  return list.map(([n, v]) => `<div class="hb"><span class="sm">${esc(n)}</span><span class="track"><i style="width:${v / m * 100}%"></i></span><b class="num">${fmt(v, dec)}${unit}</b></div>`).join('');
};
