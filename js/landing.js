// Portada: instala el service worker y muestra el boton de instalar donde el navegador lo permite.
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
{
  const b = document.getElementById('install'), how = document.getElementById('how');
  const swap = on => { b.hidden = !on; how.hidden = on; };
  let ev;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; swap(true); });
  addEventListener('appinstalled', () => swap(false));
  b.onclick = async () => { if (!ev) return; ev.prompt(); await ev.userChoice; ev = null; swap(false); };
}
