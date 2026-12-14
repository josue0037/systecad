// Lo que conecta la cola (cola.ts) con el servidor: encolar lo hecho sin
// internet, mandarlo al volver la red y guardar copias de los nodos
// compartidos para abrirlos sin señal.
import { fusionarNodos } from "@compuzells/core";
import { leerCompartido, leerVersionCompartida, listarAvisos, listarPropuestas, pedirJson, type NodoCompartidoResumen, type Respuesta, type VersionCompartida } from "./api";
import { conNuevo, decidir, nuevoIdEnvio, type CuerpoAviso, type CuerpoPropuesta, type EnvioPendiente } from "./cola";
import { guardarEnCola, hayRed, leerCopia, listarCola, quitarDeCola } from "./sinConexion";
import { marcarPropuestaEnviada, reemplazarBorrador } from "./sesion";

const rutaNodo = (nodo: string) => `/api/nodos/${encodeURIComponent(nodo)}`;

export async function encolarAviso(nodo: string, nombreNodo: string, cuerpo: CuerpoAviso): Promise<boolean> {
  return guardarEnCola({ id: nuevoIdEnvio(), tipo: "aviso", nodo, nombreNodo, creado: new Date().toISOString(), estado: "esperando", cuerpo });
}

/** Una solicitud por borrador: si ya había otra esperando, la nueva la reemplaza. */
export async function encolarPropuesta(nodo: string, nombreNodo: string, borradorId: string, cuerpo: CuerpoPropuesta): Promise<boolean> {
  const nuevo: EnvioPendiente = { id: nuevoIdEnvio(), tipo: "propuesta", nodo, nombreNodo, borradorId, creado: new Date().toISOString(), estado: "esperando", cuerpo };
  const previa = await listarCola();
  const quedan = new Set(conNuevo(previa, nuevo).map(e => e.id));
  for (const e of previa) if (!quedan.has(e.id)) await quitarDeCola(e.id);
  if (!(await guardarEnCola(nuevo))) return false;
  await marcarPropuestaEnviada(borradorId, { id: "", fecha: nuevo.creado, enCola: true });
  return true;
}

/** Manda uno ya decidido (o con el "mandar así" del técnico). */
export async function mandarEnvio(e: EnvioPendiente): Promise<Respuesta<{ id: string }>> {
  const ruta = `${rutaNodo(e.nodo)}/${e.tipo === "aviso" ? "avisos" : "propuestas"}`;
  const r = await pedirJson<{ id: string }>(ruta, e.cuerpo, { sinRedirigir: true });
  if (r.ok) {
    await quitarDeCola(e.id);
    if (e.tipo === "propuesta") await marcarPropuestaEnviada(e.borradorId, { id: r.datos.id, fecha: new Date().toISOString() });
  } else if (r.sesion) await guardarEnCola({ ...e, estado: "sesion" });
  else if (!r.sinRed) await guardarEnCola({ ...e, estado: "error", mensaje: r.mensaje });
  return r;
}

let enviando: Promise<{ enviados: number; preguntas: number }> | null = null;

/**
 * Con red, revisa la cola: lo que se hizo sobre la versión actual del nodo se
 * manda; si el nodo cambió, se deja en "cambio" para que el técnico decida.
 */
export function enviarPendientes(): Promise<{ enviados: number; preguntas: number }> {
  if (enviando) return enviando;
  enviando = (async () => {
    let enviados = 0, preguntas = 0;
    if (!hayRed()) return { enviados, preguntas };
    for (const e of await listarCola()) {
      if (e.estado !== "esperando" && e.estado !== "sesion") continue;
      const actual = await pedirJson<VersionCompartida>(rutaNodo(e.nodo), undefined, { sinRedirigir: true, sinCopia: true });
      if (!actual.ok) {
        if (actual.sinRed) break;
        if (actual.sesion) { await guardarEnCola({ ...e, estado: "sesion" }); break; }
        await guardarEnCola({ ...e, estado: "error", mensaje: actual.mensaje });
        continue;
      }
      const v = actual.datos.version.numero;
      if (decidir(e, v) === "preguntar") { await guardarEnCola({ ...e, estado: "cambio", versionActual: v }); preguntas++; continue; }
      const r = await mandarEnvio(e);
      if (r.ok) enviados++;
      else if (r.sinRed || r.sesion) break;
    }
    return { enviados, preguntas };
  })().finally(() => { enviando = null; });
  return enviando;
}

/** "Descartar": se quita de la cola; el borrador de una solicitud se queda en el navegador. */
export async function descartarEnvio(e: EnvioPendiente): Promise<void> {
  await quitarDeCola(e.id);
  if (e.tipo === "propuesta") await marcarPropuestaEnviada(e.borradorId, null);
}

/**
 * "Cambiar antes de enviar" una solicitud: sus cambios se juntan con la
 * versión nueva y el borrador queda listo para revisarlo y mandarlo otra vez.
 * Devuelve las piezas que chocaron (se dejó la de la versión nueva) o un error.
 */
export async function rehacerSobreActual(e: EnvioPendiente & { tipo: "propuesta" }): Promise<{ conflictos: string[]; version: number } | string> {
  const [base, actual] = await Promise.all([leerVersionCompartida(e.nodo, e.cuerpo.base), leerCompartido(e.nodo)]);
  if (!actual.ok) return actual.mensaje;
  if (!base.ok) return `No se encontró la versión ${e.cuerpo.base} para juntar tus cambios: ${base.mensaje}`;
  const f = fusionarNodos(base.datos.version.datos, e.cuerpo.datos, actual.datos.version.datos);
  if (!(await reemplazarBorrador(e.borradorId, JSON.stringify(f.nodo), actual.datos.version.numero))) return "No se pudo guardar el borrador en este navegador.";
  await quitarDeCola(e.id);
  return { conflictos: f.conflictos, version: actual.datos.version.numero };
}

/**
 * Con internet, deja guardada la última versión de cada nodo compartido (y sus
 * reportes y solicitudes) para poder abrirlos en la torre sin señal.
 */
export async function guardarCopiasCompartidos(nodos: NodoCompartidoResumen[]): Promise<void> {
  for (const n of nodos) {
    if (!hayRed()) return;
    const copia = await leerCopia<VersionCompartida>(rutaNodo(n.id));
    if (copia?.datos.version?.numero !== n.version) {
      const r = await leerCompartido(n.id);
      if (!r.ok || r.copia) return;
    }
    await listarAvisos(n.id);
    await listarPropuestas(n.id);
  }
}
