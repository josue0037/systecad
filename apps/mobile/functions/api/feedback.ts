import { celda, leerFeedback } from '../_lib/entrada.ts';
import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import { servidor, usaServidor } from '../_lib/servidor.ts';
import { verificarTurnstile } from '../_lib/turnstile.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Guarda un comentario en el servidor propio (o en la hoja si aún no hay
 * servidor). Quién lo manda sale solo de la sesión (cookie firmada tras entrar
 * con Google); el nombre es el registrado para ese correo en Tecnicos.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const datos = leerFeedback(await leerCuerpo(contexto.request));
  await verificarTurnstile(contexto.env, datos.turnstile, contexto.request.headers.get('cf-connecting-ip'));
  if (usaServidor(contexto.env)) {
    const { nombre } = await hoja<{ nombre?: unknown }>(contexto.env, 'estado', { correo });
    await servidor(contexto.env, 'feedback', {
      correo,
      nombre: typeof nombre === 'string' && nombre ? nombre.slice(0, 120) : correo,
      tipo: datos.tipo,
      texto: datos.texto,
      ficha: datos.ficha,
      pantalla: datos.pantalla,
      dispositivo: datos.dispositivo,
      version: datos.version,
      topologia: datos.topologia,
    });
    return json({ ok: true });
  }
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
