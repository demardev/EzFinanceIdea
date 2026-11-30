/* Lo que comparten las dos acciones de `leer-estado` (leer un documento y
   sugerir categorías): respuestas, permiso y cupo con el token del usuario,
   tokens usados y errores de la IA. */

import Anthropic from 'npm:@anthropic-ai/sdk@1.4.0';
import { ErrorLectura, type Tokens } from './lector.ts';

const URL_BASE = Deno.env.get('SUPABASE_URL');
const ANON = Deno.env.get('SUPABASE_ANON_KEY');
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function responder(estado: number, cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), {
    status: estado, headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

const MOTIVOS: Record<string, [number, string]> = {
  sin_sesion: [401, 'Tu sesión expiró. Vuelve a entrar.'],
  sin_funcion: [403, 'El asistente de tarjetas es parte del plan premium.'],
  sin_cupo: [429, 'Ya usaste todas las lecturas de este mes.'],
  sin_cupo_dia: [429, 'Ya usaste las lecturas de hoy. Mañana puedes seguir.'],
  sin_cupo_global: [429, 'El asistente llegó a su límite de hoy. Intenta mañana.'],
};

export const negar = (motivo: string) => {
  const [estado, mensaje] = MOTIVOS[motivo] ?? MOTIVOS.sin_sesion;
  return responder(estado, { error: mensaje });
};

const rpc = (token: string, funcion: string, args: unknown) =>
  fetch(`${URL_BASE}/rest/v1/rpc/${funcion}`, {
    method: 'POST', body: JSON.stringify(args),
    headers: { apikey: ANON!, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });

/** ¿Su plan tiene el asistente? Sin descontar nada. null = sí, si no el motivo. */
export async function motivoSinFuncion(token: string): Promise<string | null> {
  const r = await rpc(token, 'tiene_funcion', { p_clave: 'asistente_tarjetas' });
  if (!r.ok) return 'sin_sesion';
  return (await r.json()) === true ? null : 'sin_funcion';
}

/** Descuenta la lectura con el token del usuario: la base decide si puede. */
export async function permiso(token: string) {
  const r = await rpc(token, 'usar_asistente_tarjetas', {});
  if (!r.ok) return { permitido: false, motivo: 'sin_sesion' };
  return await r.json();
}

/* Si no se puede guardar, la lectura sigue: es para medir, no para cobrar. */
export async function registrarTokens(token: string, { entrada, salida }: Tokens) {
  try {
    const r = await rpc(token, 'registrar_tokens_asistente', { p_entrada: entrada, p_salida: salida });
    if (!r.ok) console.error('[leer-estado] tokens no guardados', r.status);
  } catch (e) {
    console.error('[leer-estado] tokens no guardados', e);
  }
}

export function errorDeIA(e: unknown) {
  if (e instanceof ErrorLectura) return responder(e.estado, { error: e.message });
  if (e instanceof Anthropic.RateLimitError) {
    return responder(429, { error: 'El asistente está ocupado. Intenta en un minuto.' });
  }
  if (e instanceof Anthropic.AuthenticationError) {
    return responder(503, { error: 'El asistente no está configurado.' });
  }
  if (e instanceof Anthropic.BadRequestError) {
    return responder(422, { error: 'El asistente no pudo abrir ese archivo.' });
  }
  console.error('[leer-estado]', e);
  return responder(502, { error: 'El asistente no respondió. Intenta de nuevo.' });
}
