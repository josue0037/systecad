import { celda, leerFeedback } from '../_lib/entrada.ts';
import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import { verificarTurnstile } from '../_lib/turnstile.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Guarda un comentario en la hoja. Quién lo manda sale solo de la sesión
 * (cookie firmada tras entrar con Google): la hoja pone el nombre registrado para ese correo.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const datos = leerFeedback(await leerCuerpo(contexto.request));
  await verificarTurnstile(contexto.env, datos.turnstile, contexto.request.headers.get('cf-connecting-ip'));
  await hoja(contexto.env, 'feedback', {
    correo,
    tipo: datos.tipo,
    texto: celda(datos.texto),
    ficha: datos.ficha ?? '',
    pantalla: celda(datos.pantalla),
    dispositivo: celda(datos.dispositivo),
    version: celda(datos.version),
    topologia: celda(datos.topologia),
  });
  return json({ ok: true });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
