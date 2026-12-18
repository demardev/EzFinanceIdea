/* Deslizar en la pila de tarjetas: con la tarjeta abierta, arrastrar el
   plástico a la izquierda abre la siguiente y a la derecha la anterior. El
   plástico sigue al dedo (solo transform) y vuelve a su lugar al soltar.
   Se conecta una vez al contenedor y sirve para todos los repintados. */

const UMBRAL = 60;        // px de arrastre horizontal para cambiar de tarjeta
const RESISTENCIA = 0.35; // cuánto del arrastre se ve en el plástico

function vecina(tarjeta, haciaAdelante) {
  const otra = haciaAdelante ? tarjeta.nextElementSibling : tarjeta.previousElementSibling;
  return otra?.classList.contains('tarjeta') ? otra : null;
}

function soltar(plastico) {
  plastico.style.transition = 'transform 320ms cubic-bezier(.32,.72,0,1)';
  plastico.style.transform = '';
  setTimeout(() => { plastico.style.transition = ''; }, 340);
}

/** alElegir(id) abre esa tarjeta en la pila. */
export function conectarDeslizarPila(contenedor, alElegir) {
  let g = null;
  contenedor.addEventListener('touchstart', (e) => {
    const plastico = e.target.closest('.tarjeta.abierta .plastico');
    if (!plastico || e.touches.length > 1) { g = null; return; }
    const t = e.touches[0];
    g = { plastico, x: t.clientX, y: t.clientY, dx: 0, horizontal: null };
  }, { passive: true });

  contenedor.addEventListener('touchmove', (e) => {
    if (!g) return;
    const t = e.touches[0];
    g.dx = t.clientX - g.x;
    const dy = t.clientY - g.y;
    /* Se decide una vez: si empezó vertical, es scroll de la página. */
    if (g.horizontal === null && Math.hypot(g.dx, dy) > 8) g.horizontal = Math.abs(g.dx) > Math.abs(dy);
    if (!g.horizontal) return;
    g.plastico.style.transition = 'none';
    g.plastico.style.transform = `translateX(${g.dx * RESISTENCIA}px)`;
  }, { passive: true });

  contenedor.addEventListener('touchend', () => {
    if (!g) return;
    const { plastico, dx, horizontal } = g;
    g = null;
    if (!horizontal) return;
    soltar(plastico);
    if (Math.abs(dx) < UMBRAL) return;
    const otra = vecina(plastico.closest('.tarjeta'), dx < 0);
    if (otra) alElegir(otra.dataset.tarjeta);
  });
}
