# Plato y disco

PWA de comidas (con escáner de códigos de barras) y entrenamientos. JavaScript sin framework ni compilación: se sirve tal cual.

## Ponerla en el móvil

La cámara y el modo sin conexión exigen HTTPS, así que hay que subirla a un hosting estático.

1. Crea un repositorio en GitHub y sube **el contenido** de esta carpeta (`index.html` en la raíz).
2. Settings > Pages > Deploy from a branch > `main` / root.
3. Abre la dirección que te da en el móvil e instálala:
   - Android (Chrome): menú > Añadir a pantalla de inicio / Instalar.
   - iPhone (Safari): Compartir > Añadir a pantalla de inicio. Hazlo **antes** de meter datos: la app instalada no comparte almacenamiento con Safari, y Safari puede borrar los datos de webs no instaladas tras 7 días sin uso.

En el ordenador: `python3 -m http.server 8000` y abre `http://localhost:8000` (localhost cuenta como seguro).

## Estructura

| Archivo | Qué hace |
|---|---|
| `index.html`, `landing.css`, `js/landing.js`, `img/` | Portada. La app instalada la salta y abre `app.html` |
| `app.html`, `styles.css` | La app |
| `js/store.js` | IndexedDB con copia en memoria, exportar y restaurar |
| `js/off.js` | Cliente de Open Food Facts y validación del dígito de control |
| `js/scanner.js` | Cámara; BarcodeDetector nativo o ZXing (WebAssembly) |
| `js/food.js` | Diario, búsqueda, medidas propias (lonchas…), comidas guardadas, recetas y aviso de copia |
| `js/gym.js` | Rutinas, entreno en curso, descansos, récords y propuesta de peso |
| `js/progress.js`, `js/charts.js` | Gráficas, peso, objetivos y copias |
| `js/foods-data.js`, `js/exercises-data.js` | Listas de base, fáciles de ampliar |
| `sw.js` | Caché sin conexión. **Sube `VERSION` cada vez que cambies algo** o el móvil seguirá con la versión vieja |

Al final de `foods-data.js` puedes añadir alimentos, pero no reordenes los que hay: su id es la posición.

Datos de productos: Open Food Facts (ODbL). Límite: 15 consultas de producto y 10 búsquedas por minuto.
