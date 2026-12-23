// Cliente de Open Food Facts (base de datos abierta, licencia ODbL).
import { num } from './ui.js';
const HOST = 'https://world.openfoodfacts.org';
const SEARCH = 'https://search.openfoodfacts.org/search'; // buscador oficial: cgi/search.pl responde 503 sin cuenta
// Sin "quantity" la ficha llega sin product_quantity ni su unidad.
const FIELDS = 'code,product_name,product_name_es,brands,quantity,product_quantity,product_quantity_unit,serving_quantity,nutriments';
const ID = 'app_name=PlatoYDisco&app_version=1.0';

// Digito de control GS1: descarta lecturas erroneas de la camara antes de gastar una peticion.
export function validCode(c) {
  if (!/^(\d{8}|\d{12,14})$/.test(c)) return false;
  const d = [...c].map(Number), k = d.pop();
  const s = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0);
  return (10 - s % 10) % 10 === k;
}
// UPC-A es un EAN-13 con un cero delante; se guarda en una unica forma.
export const normCode = c => c.length === 12 ? '0' + c : c;

const text = v => typeof v === 'string' ? v : Array.isArray(v) ? v.map(x => String(x).replace(/^\w\w:/, '')).join(', ') : ''; // el buscador da las marcas como "xx:Marca"
export function toProduct(p) {
  const n = p.nutriments || {}, g = k => { const v = num(n[k + '_100g']); return v != null && v >= 0 ? v : null; };
  const kj = g('energy-kj') ?? g('energy');
  const salt = g('salt') ?? (g('sodium') != null ? g('sodium') * 2.5 : null);
  return {
    code: String(p.code || ''), name: text(p.product_name_es) || text(p.product_name), brand: text(p.brands).split(',')[0].trim(),
    per100: {
      kcal: g('energy-kcal') ?? (kj != null ? kj / 4.184 : null), protein: g('proteins'), carbs: g('carbohydrates'),
      sugars: g('sugars'), fat: g('fat'), satfat: g('saturated-fat'), fiber: g('fiber'), salt,
    },
    unit: /^(ml|cl|l)$/i.test(p.product_quantity_unit || '') ? 'ml' : 'g',
    pack: num(p.product_quantity) || null, serving: num(p.serving_quantity) || null, source: 'off',
  };
}

async function call(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (r.status === 404) return null;
    if (r.status === 429 || r.status === 503) throw new Error('Open Food Facts está saturado. Espera un minuto y vuelve a probar.');
    if (!r.ok) throw new Error('Open Food Facts ha respondido con un error.');
    return await r.json();
  } catch (e) {
    if (e.name === 'AbortError' || e instanceof TypeError) throw new Error(navigator.onLine ? 'No se ha podido consultar Open Food Facts.' : 'No hay conexión.');
    throw e;
  } finally { clearTimeout(t); }
}
export async function byCode(code) {
  const j = await call(`${HOST}/api/v2/product/${code}.json?fields=${FIELDS}&${ID}`);
  return j?.product && j.status !== 0 ? { ...toProduct(j.product), code } : null;
}
export async function search(q) {
  // Solo palabras y numeros: los signos son operadores del buscador y dan error 400.
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+(?:[.,]\p{N}+)*%?/gu)?.join(' ');
  if (!words) return [];
  const j = await call(`${SEARCH}?q=${encodeURIComponent(words + ' countries:"en:spain"')}&langs=es&page_size=25&fields=${FIELDS}`);
  return (j?.hits || []).map(toProduct).filter(p => p.name && p.per100.kcal != null);
}
