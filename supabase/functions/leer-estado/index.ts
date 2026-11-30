/* Edge Function `leer-estado` (asistente de tarjetas, premium).

   { archivo: <base64>, tipo: 'application/pdf' | 'image/…' | 'text/plain' }
   o { archivos: [{ archivo, tipo }, …] } (hasta 5 partes de un mismo documento)
     -> { lectura, quedan: { hoy, mes } }
   { accion: 'categorizar', items: [{ id, concepto, tipo }], categorias: [{ id, nombre, tipo }] }
     -> { categorias: { idDelArreglo: categoria_id }, quedan }   (categorizar.ts)

   1. Valida la sesión con el token de quien llama. Nunca usa la llave de
      servicio: no lee ni escribe datos de nadie.
   2. Pregunta a la base, con ese token, si su plan tiene la función; cuenta
      los tokens del documento (gratis) y rechaza los muy largos; y solo
      entonces descuenta la lectura: 10 al día y 30 al mes por usuario, 100 al
      día para toda la app (usar_asistente_tarjetas, sql/17).
   3. La IA lee el documento (lector.ts) y se guardan los tokens que usó
      (registrar_tokens_asistente, sql/16). La respuesta se limpia con
      js/calc/estado-cuenta.js. Si cuadra o no lo decide la app.
   El archivo no se guarda en ningún lado.

   Secreto (supabase secrets set): ANTHROPIC_API_KEY.
   SUPABASE_URL y SUPABASE_ANON_KEY los pone Supabase. */

import { normalizarLectura } from '../../../js/calc/estado-cuenta.js';
import { leerConIA, contarTokens, TIPOS, MAX_TOKENS_ENTRADA, type Archivo } from './lector.ts';
import { CORS, responder, negar, motivoSinFuncion, permiso, registrarTokens, errorDeIA } from './comun.ts';
import { categorizar } from './categorizar.ts';

const MAX_BASE64 = 10 * 1024 * 1024;   // ~7.5 MB de archivo

const MAX_ARCHIVOS = 5;   // partes de un mismo documento que se leen juntas

/** Todo lo que se revisa antes de gastar. null = se puede leer. */
async function antesDeLeer(token: string, archivos: Archivo[]) {
  if (!archivos.length || archivos.length > MAX_ARCHIVOS
      || archivos.some((a) => !a?.archivo || !TIPOS.includes(a.tipo))) {
    return responder(400, { error: `Sube de 1 a ${MAX_ARCHIVOS} PDF, fotos o texto del estado de cuenta.` });
  }
  const total = archivos.reduce((n, a) => n + a.archivo.length, 0);
  if (total > MAX_BASE64) return responder(413, { error: 'Los archivos son muy grandes.' });
  if (!Deno.env.get('ANTHROPIC_API_KEY')) {
    return responder(503, { error: 'El asistente todavía no está configurado.' });
  }
  const motivo = await motivoSinFuncion(token);
  if (motivo) return negar(motivo);
  try {
    if (await contarTokens(archivos) > MAX_TOKENS_ENTRADA) {
      return responder(413, { error: 'El documento es muy largo: sube solo las páginas del estado de cuenta.' });
    }
  } catch (e) {
    return errorDeIA(e);
  }
  return null;
}

type Cuerpo = { archivo?: string; tipo?: string; archivos?: Archivo[] };

async function leer(token: string, cuerpo: Cuerpo) {
  /* Un archivo, o varias partes de un mismo documento (capturas, páginas). */
  const archivos = Array.isArray(cuerpo.archivos) ? cuerpo.archivos
    : [{ archivo: cuerpo.archivo ?? '', tipo: cuerpo.tipo ?? '' }];
  const rechazo = await antesDeLeer(token, archivos);
  if (rechazo) return rechazo;

  const uso = await permiso(token);
  if (!uso.permitido) return negar(uso.motivo);

  let crudo;
  try {
    crudo = await leerConIA(archivos, (t) => registrarTokens(token, t));
  } catch (e) {
    return errorDeIA(e);
  }
  try {
    return responder(200, { lectura: normalizarLectura(crudo),
                            quedan: { hoy: uso.quedan_hoy, mes: uso.quedan_mes } });
  } catch (e) {
    return responder(422, { error: (e as Error).message });
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder(405, { error: 'Solo POST.' });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return responder(401, { error: 'Falta la sesión.' });
  let cuerpo;
  try { cuerpo = await req.json(); } catch { return responder(400, { error: 'Cuerpo inválido.' }); }
  return cuerpo?.accion === 'categorizar' ? categorizar(token, cuerpo) : leer(token, cuerpo);
});
