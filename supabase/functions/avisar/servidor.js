/* La base desde la función, con la llave de servicio: se salta las políticas.
   Por eso lo que leen los repos pasa por clienteDeUsuario(), que amarra CADA
   consulta a un usuario (user_id=eq.<id>) y no deja escribir nada. */

const URL_BASE = Deno.env.get('SUPABASE_URL');
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

/* Igual que js/api/client.js: un arreglo repite la columna (fecha=gte…&fecha=lte…). */
function consulta(filtros) {
  const pares = [];
  for (const [clave, valor] of Object.entries(filtros)) {
    for (const uno of Array.isArray(valor) ? valor : [valor]) pares.push([clave, uno]);
  }
  return `?${new URLSearchParams(pares)}`;
}

async function rest(ruta, opciones = {}) {
  const respuesta = await fetch(`${URL_BASE}/rest/v1/${ruta}`, {
    ...opciones,
    headers: { apikey: SERVICIO, Authorization: `Bearer ${SERVICIO}`,
               'Content-Type': 'application/json', ...opciones.headers },
  });
  if (!respuesta.ok) {
    const error = new Error(`${opciones.method ?? 'GET'} ${ruta.split('?')[0]} → ${respuesta.status}`);
    error.estado = respuesta.status;
    throw error;
  }
  const texto = await respuesta.text();   // un upsert responde 201 sin cuerpo
  return texto ? JSON.parse(texto) : null;
}

/* Las funciones de la base que suman en el servidor (sql/20, sql/21) filtran
   con auth.uid(), que con la llave de servicio no existe: devolverían vacío.
   Se responde como si no existieran (404) y los repos caen a leer la tabla,
   que sí va amarrada al usuario. */
function sinRpc() {
  return Promise.reject(Object.assign(new Error('Sin funciones de la base en avisos.'), { estado: 404 }));
}

/** El `cliente` que esperan los repos de la app, de solo lectura y de un solo usuario. */
export function clienteDeUsuario(userId) {
  const soloLectura = () => { throw new Error('La función de avisos solo lee.'); };
  return {
    seleccionar: (tabla, filtros = {}) =>
      rest(`${tabla}${consulta({ select: '*', ...filtros, user_id: `eq.${userId}` })}`),
    insertar: soloLectura, actualizar: soloLectura, eliminar: soloLectura, rpc: sinRpc,
  };
}

/* El veredicto del plan que se avisó la última vez (sql/22): así el cambio se
   dice una sola vez y no cada noche. */
export async function nivelAvisado(userId) {
  const [fila] = await rest(`avisos_estado?user_id=eq.${userId}&select=nivel_plan`);
  return fila?.nivel_plan;
}

export function guardarNivelAvisado(userId, nivel) {
  return rest('avisos_estado', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, nivel_plan: nivel, actualizado: new Date().toISOString() }),
  });
}

/** Las funciones del plan de un usuario (sql/11): ['prestamos', …].
    Con la llave de servicio las políticas no aplican, así que se pregunta. */
export async function funcionesDe(userId) {
  try {
    const filas = await rest('rpc/funciones_de_usuario', {
      method: 'POST', body: JSON.stringify({ p_usuario: userId }),
    });
    return (filas ?? []).map((f) => (typeof f === 'string' ? f : Object.values(f)[0]));
  } catch { return []; }   // sin el SQL todavía: ninguna
}

/** Todas las suscripciones, o las de un usuario. */
export function suscripciones(userId) {
  const filtro = userId ? { user_id: `eq.${userId}` } : {};
  return rest(`suscripciones_push${consulta({ select: 'id,user_id,endpoint,p256dh,auth', ...filtro })}`);
}

export function borrarSuscripcion(id) {
  return rest(`suscripciones_push?id=eq.${id}`, { method: 'DELETE' });
}

/* Las llamadas internas (el cron de las 8 pm y el disparador de la bandeja)
   traen un secreto que vive en `config_privada`, una tabla sin políticas:
   solo la leen la base misma y esta llave de servicio. */
export async function secretoValido(recibido) {
  if (!recibido) return false;
  const [fila] = await rest('config_privada?clave=eq.avisos_secreto&select=valor');
  return Boolean(fila) && fila.valor === recibido;
}
