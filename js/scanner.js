// Lector de codigos. Usa BarcodeDetector si el navegador lo trae (Android, mas rapido)
// y ZXing compilado a WebAssembly si no (iPhone).
import { $, sheet, icon } from './ui.js';
import { validCode, normCode } from './off.js';
const NATIVE = ['ean_13', 'ean_8', 'upc_a'];
let reader;

const script = src => new Promise((ok, ko) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => ko(new Error('No se ha podido cargar el lector.'));
  document.head.append(s);
});
async function make() {
  if ('BarcodeDetector' in window) {
    const f = await BarcodeDetector.getSupportedFormats().catch(() => []);
    if (f.includes('ean_13')) {
      const d = new BarcodeDetector({ formats: NATIVE.filter(x => f.includes(x)) });
      return async src => (await d.detect(src)).map(r => r.rawValue);
    }
  }
  await script('vendor/zxing-reader.js');
  await ZXingWASM.prepareZXingModule({ overrides: { locateFile: p => p.endsWith('.wasm') ? 'vendor/zxing_reader.wasm' : p }, fireImmediately: true });
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  return async src => {
    const w = src.videoWidth || src.width, h = src.videoHeight || src.height, k = Math.min(1, 1280 / Math.max(w, h));
    cv.width = w * k; cv.height = h * k;
    cx.drawImage(src, 0, 0, cv.width, cv.height);
    const r = await ZXingWASM.readBarcodes(cx.getImageData(0, 0, cv.width, cv.height), { formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, maxNumberOfSymbols: 1 });
    return r.map(x => x.text);
  };
}
const getReader = () => reader ??= make().catch(e => { reader = null; throw e; });
const pick = list => { const c = list.map(s => s.replace(/\D/g, '')).find(validCode); return c && normCode(c); };

const why = e => ({
  NotAllowedError: 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador para esta página.',
  NotFoundError: 'Este dispositivo no tiene cámara.',
  NotReadableError: 'Otra aplicación está usando la cámara.',
}[e.name] || (window.isSecureContext ? e.message : 'La cámara solo funciona si la página se abre con https.'));

export function scan(found) {
  let stream, dead = false;
  const stop = () => { dead = true; stream?.getTracks().forEach(t => t.stop()); };
  const d = sheet('Escanear', `
    <div class="cam"><video playsinline muted autoplay></video><div class="aim"></div><p id="cammsg">Abriendo la cámara…</p></div>
    <form class="row" data-submit="typed"><input id="typedcode" name="code" inputmode="numeric" autocomplete="off" placeholder="O escribe el número" aria-label="Número del código de barras"><button class="btn">Buscar</button></form>
    <label class="btn alt wide">${icon('photo')}Leer desde una foto<input id="codephoto" type="file" accept="image/*" hidden></label>
    <div class="warn" id="camerr" hidden></div>`, { full: true, onclose: stop });
  const msg = t => { const m = $('#cammsg', d); if (m) m.textContent = t; };
  const err = t => { const m = $('#camerr', d); m.hidden = false; m.textContent = t; };
  const hit = c => { if (dead) return; navigator.vibrate?.(60); d.close(); found(c); };

  $('form', d).addEventListener('submit', e => {
    e.preventDefault(); e.stopPropagation();
    const c = $('#typedcode', d).value.replace(/\D/g, '');
    validCode(c) ? hit(normCode(c)) : err('Ese número no es un código de barras válido: revisa los dígitos.');
  });
  $('#codephoto', d).onchange = async e => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      const c = pick(await (await getReader())(await createImageBitmap(f)));
      c ? hit(c) : err('No se ve ningún código en la foto. Prueba más cerca y con más luz.');
    } catch (x) { err(why(x)); }
  };

  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no da acceso a la cámara.');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (dead) return stop();
      const v = $('video', d), track = stream.getVideoTracks()[0];
      v.srcObject = stream;
      await v.play();
      const caps = track.getCapabilities?.() || {};
      if (caps.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      if (caps.torch) {
        const b = document.createElement('button');
        let lit = false;
        b.className = 'ico torch'; b.ariaLabel = 'Linterna'; b.innerHTML = icon('torch');
        b.onclick = () => track.applyConstraints({ advanced: [{ torch: lit = !lit }] }).catch(() => {});
        $('.cam', d).append(b);
      }
      const read = await getReader();
      msg('Centra el código en el recuadro');
      let last;
      while (!dead) { // dos lecturas iguales seguidas: evita falsos positivos con la imagen movida
        const c = v.readyState >= 2 && pick(await read(v).catch(() => []));
        if (c && c === last) return hit(c);
        last = c || last;
        await new Promise(r => setTimeout(r, 120));
      }
    } catch (e) { if (!dead) { msg(''); err(why(e)); } }
  })();
}
