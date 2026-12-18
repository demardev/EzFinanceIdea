/* Recarga la app cuando se activa una versión nueva del service worker.

   Sin esto, la pantalla abierta sigue corriendo el JS viejo hasta que la
   recargas a mano (y en el iPhone la PWA puede quedarse abierta días). Dos
   cuidados:
   - Nunca recarga con un formulario abierto: se perdería lo que escribías.
     Espera a que lo cierres.
   - La primera instalación no cuenta: lo que corre ya es lo nuevo. */

const ESPERA_MS = 1500;

const hayFormularioAbierto = () => Boolean(document.querySelector('.sheet'));

/** Al volver a la app se pregunta si hay versión nueva. */
function revisarAlVolver(intentar) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
    intentar();
  });
}

export function recargarConVersionNueva() {
  if (!('serviceWorker' in navigator)) return;
  const habiaVersion = Boolean(navigator.serviceWorker.controller);
  let pendiente = false;

  function intentar() {
    if (!pendiente) return;
    if (hayFormularioAbierto() || document.visibilityState !== 'visible') {
      setTimeout(intentar, ESPERA_MS);
      return;
    }
    pendiente = false;
    location.reload();
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaVersion) return;
    pendiente = true;
    intentar();
  });
  revisarAlVolver(intentar);
}
