// Persistencia. IndexedDB (y no localStorage) porque aguanta mas datos y escribe
// registro a registro. Todo se carga en memoria al arrancar: unos miles de filas
// no son problema y permite pintar las vistas de forma sincrona.
const STORES = ['entries', 'products', 'workouts', 'routines', 'exercises', 'weights', 'kv'];
export const mem = Object.fromEntries(STORES.map(s => [s, new Map()]));
let db, onError = () => {};

const done = tx => new Promise((ok, ko) => {
  tx.oncomplete = ok;
  tx.onerror = tx.onabort = () => ko(tx.error);
});

export async function open(fail) {
  onError = fail;
  db = await new Promise((ok, ko) => {
    const r = indexedDB.open('plato-y-disco', 1);
    r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  const tx = db.transaction(STORES);
  await Promise.all(STORES.map(s => new Promise((ok, ko) => {
    const r = tx.objectStore(s).getAll();
    r.onsuccess = () => { r.result.forEach(o => mem[s].set(o.id, o)); ok(); };
    r.onerror = () => ko(r.error);
  })));
  navigator.storage?.persist?.(); // pide al navegador que no borre los datos
}

export const all = s => [...mem[s].values()];
export const get = (s, id) => mem[s].get(id);

export function put(s, o) {
  mem[s].set(o.id, o);
  const tx = db.transaction(s, 'readwrite');
  tx.objectStore(s).put(o);
  tx.commit?.(); // confirma ya: si cierras la app justo despues, el cambio no se pierde
  done(tx).catch(onError);
  return o;
}
export function del(s, id) {
  mem[s].delete(id);
  const tx = db.transaction(s, 'readwrite');
  tx.objectStore(s).delete(id);
  tx.commit?.();
  done(tx).catch(onError);
}

export const kv = (id, def) => mem.kv.get(id)?.value ?? def;
export const setKv = (id, value) => value == null ? del('kv', id) : put('kv', { id, value });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const dump = () => ({
  app: 'plato-y-disco', version: 1, exported: new Date().toISOString(),
  data: Object.fromEntries(STORES.map(s => [s, all(s)])),
});

// Todo en una sola transaccion: o se restaura la copia entera o no se toca nada.
export async function restore(json) {
  if (json?.app !== 'plato-y-disco' || !json.data) throw new Error('El archivo no es una copia de Plato y disco.');
  for (const s of STORES) {
    if (!Array.isArray(json.data[s] ?? []) || (json.data[s] ?? []).some(o => o?.id == null)) throw new Error('La copia está dañada.');
  }
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) {
    const st = tx.objectStore(s);
    st.clear();
    (json.data[s] ?? []).forEach(o => st.put(o));
  }
  await done(tx);
  for (const s of STORES) mem[s] = new Map((json.data[s] ?? []).map(o => [o.id, o]));
}
