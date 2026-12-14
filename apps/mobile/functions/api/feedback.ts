import { leerFeedback } from '../_lib/entrada.ts';
import { atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import { servidor } from '../_lib/servidor.ts';
import { estadoTecnico } from '../_lib/tecnicos.ts';
import { verificarTurnstile } from '../_lib/turnstile.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Guarda un comentario en el servidor propio. Quién lo manda sale solo de la
 * sesión (cookie firmada tras entrar con Google); el nombre es el registrado
 * para ese correo en la lista de técnicos.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const datos = leerFeedback(await leerCuerpo(contexto.request));
  await verificarTurnstile(contexto.env, datos.turnstile, contexto.request.headers.get('cf-connecting-ip'));
  const { nombre } = await estadoTecnico(contexto.env, correo);
  await servidor(contexto.env, 'feedback', {
    correo,
    nombre,
    tipo: datos.tipo,
    texto: datos.texto,
    ficha: datos.ficha,
    pantalla: datos.pantalla,
    dispositivo: datos.dispositivo,
    version: datos.version,
    topologia: datos.topologia,
  });
  return json({ ok: true });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
