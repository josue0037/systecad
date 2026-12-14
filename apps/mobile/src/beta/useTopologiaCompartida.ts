import { useCallback, useEffect, useRef, useState } from "react";
import { useDataStore } from "../topology-app/store/dataStore";
import { useCatalogStore } from "../topology-app/store/catalogStore";
import { cargarTopologiaCompartida, escribirSesion, instantanea, hayTopologiaLocal, marcarRevisionCompartida, revisionCompartidaLocal } from "./sesion";
import { guardarTopologiaCompartida, leerTopologiaCompartida, type TopologiaCompartida } from "./api";

type EstadoSync = "paused" | "loading" | "saved" | "saving" | "error" | "conflict";
interface Conflicto { autor: string; actualizado: string; lienzoLocal: boolean }

/** Sincroniza el lienzo de beta con control de versión y conserva las fotos privadas del equipo. */
export function useTopologiaCompartida(activa: boolean) {
  const [estado, setEstado] = useState<EstadoSync>("paused");
  const [conflicto, setConflicto] = useState<Conflicto | null>(null);
  /** Por qué no se sincroniza: el mensaje del servidor, con su código si lo trae. */
  const [detalle, setDetalle] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const fallo = useCallback((e: unknown) => { setDetalle(e instanceof Error ? e.message : String(e)); setEstado("error"); }, []);
  const revision = useRef<number | null>(null);
  const cicloSync = useRef(0);
  const generacion = useRef(0);
  const suprimir = useRef(false);
  const sucia = useRef(false);
  const guardando = useRef(false);
  const bloqueo = useRef(false);
  const inicializando = useRef(false);
  const reintentos = useRef(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vivo = useRef(false);

  const aplicar = useCallback((estadoRemoto: TopologiaCompartida) => {
    if (!estadoRemoto.topologia) return false;
    suprimir.current = true;
    try {
      cargarTopologiaCompartida(estadoRemoto.topologia);
      revision.current = estadoRemoto.revision;
      marcarRevisionCompartida(estadoRemoto.revision);
      sucia.current = false;
      bloqueo.current = false;
      setConflicto(null);
      escribirSesion();
    } finally { suprimir.current = false; }
    return true;
  }, []);

  const leerConflicto = useCallback(async (remoto?: TopologiaCompartida, lienzoLocal = false) => {
    const actual = remoto ?? await leerTopologiaCompartida();
    bloqueo.current = true;
    setConflicto({ autor: actual.autor || "otro técnico", actualizado: actual.actualizado, lienzoLocal });
    revision.current = actual.revision;
    setEstado("conflict");
  }, []);

  const guardar = useCallback(async () => {
    if (!vivo.current || inicializando.current || guardando.current || !sucia.current || revision.current === null || bloqueo.current) return false;
    const ciclo = cicloSync.current;
    if (temporizador.current) clearTimeout(temporizador.current);
    guardando.current = true;
    const inicio = generacion.current;
    setEstado("saving");
    try {
      const resultado = await guardarTopologiaCompartida(revision.current, instantanea(true));
      if (!vivo.current || ciclo !== cicloSync.current) return false;
      if (resultado.conflicto) {
        await leerConflicto(await leerTopologiaCompartida());
        return false;
      } else {
        revision.current = resultado.revision;
        marcarRevisionCompartida(resultado.revision);
        reintentos.current = 0;
        if (generacion.current === inicio) sucia.current = false;
        escribirSesion();
        setEstado("saved");
        return true;
      }
    } catch (e) {
      if (!vivo.current || ciclo !== cicloSync.current) return false;
      reintentos.current += 1;
      fallo(e);
      return false;
    } finally {
      guardando.current = false;
      if (sucia.current && !bloqueo.current && vivo.current && ciclo === cicloSync.current) {
        const demora = reintentos.current ? Math.min(30000, 1000 * 2 ** Math.min(reintentos.current, 5)) : 700;
        temporizador.current = setTimeout(() => void guardar(), demora);
      }
    }
  }, [leerConflicto, fallo]);

  const resolver = useCallback(async (decision: "remote" | "local") => {
    try {
      const remoto = await leerTopologiaCompartida();
      if (decision === "remote") {
        if (!aplicar(remoto)) throw new Error("El lienzo compartido todavía está vacío.");
        setEstado("saved");
        return true;
      }
      revision.current = remoto.revision;
      sucia.current = true;
      bloqueo.current = false;
      setConflicto(null);
      return await guardar();
    } catch (e) {
      fallo(e);
      return false;
    }
  }, [aplicar, guardar, fallo]);

  useEffect(() => {
    if (!activa) {
      setEstado("paused");
      // el aviso de conflicto es de Práctica: no se queda encima de un nodo o del ejemplo
      setConflicto(null);
      return;
    }
    const ciclo = ++cicloSync.current;
    vivo.current = true;
    bloqueo.current = false;
    inicializando.current = true;
    setEstado("loading");
    let unsubDatos: (() => void) | undefined;
    let unsubCatalogo: (() => void) | undefined;
    const aplicarSuscripciones = () => {
      const cambio = () => {
        if (suprimir.current || !vivo.current) return;
        generacion.current += 1;
        sucia.current = true;
        escribirSesion();
        setEstado("saving");
        if (temporizador.current) clearTimeout(temporizador.current);
        temporizador.current = setTimeout(() => void guardar(), 700);
      };
      unsubDatos = useDataStore.subscribe(cambio);
      unsubCatalogo = useCatalogStore.subscribe(cambio);
    };
    const iniciar = async () => {
      const inicio = generacion.current;
      let tieneConflicto = false;
      try {
        const remoto = await leerTopologiaCompartida();
        if (ciclo !== cicloSync.current || !vivo.current) return;
        // de vuelta a Práctica sin haber cambiado nada desde la última sincronización: solo se trae lo más nuevo
        const reanuda = revision.current !== null && revision.current === revisionCompartidaLocal() && !sucia.current;
        if (remoto.topologia && reanuda) aplicar(remoto);
        else if (remoto.topologia && revisionCompartidaLocal() !== remoto.revision && hayTopologiaLocal()) {
          revision.current = remoto.revision;
          tieneConflicto = true;
          await leerConflicto(remoto, true);
        } else if (remoto.topologia && generacion.current !== inicio) {
          revision.current = remoto.revision;
          tieneConflicto = true;
          await leerConflicto(remoto);
        } else if (remoto.topologia) aplicar(remoto);
        else {
          revision.current = remoto.revision;
          sucia.current = true;
          const inicial = await guardarTopologiaCompartida(remoto.revision, instantanea(true));
          if (ciclo !== cicloSync.current || !vivo.current) return;
          if (inicial.conflicto) {
            const ganador = await leerTopologiaCompartida();
            if (!aplicar(ganador)) throw new Error("El lienzo compartido no está disponible.");
          } else {
            revision.current = inicial.revision;
            marcarRevisionCompartida(inicial.revision);
            if (generacion.current === inicio) sucia.current = false;
          }
        }
        if (!tieneConflicto) { setDetalle(null); setEstado("saved"); }
      } catch (e) {
        if (ciclo === cicloSync.current && vivo.current) fallo(e);
      }
      if (ciclo !== cicloSync.current || !vivo.current) return;
      inicializando.current = false;
      if (sucia.current && !bloqueo.current && vivo.current) temporizador.current = setTimeout(() => void guardar(), 700);
    };
    aplicarSuscripciones();
    void iniciar();

    const revisar = async () => {
      if (!vivo.current || inicializando.current || guardando.current || typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const remoto = await leerTopologiaCompartida();
        if (ciclo !== cicloSync.current || !vivo.current) return;
        if (revision.current === null) {
          if (remoto.topologia) aplicar(remoto);
          else {
            revision.current = remoto.revision;
            sucia.current = true;
            if (!await guardar()) return;
          }
          setDetalle(null);
          setEstado("saved");
          return;
        }
        if (remoto.revision === revision.current) return;
        if (sucia.current) await leerConflicto(remoto);
        else if (aplicar(remoto)) setEstado("saved");
      } catch (e) { if (ciclo === cicloSync.current && vivo.current && revision.current === null) fallo(e); }
    };
    const alVolver = () => { if (document.visibilityState === "visible") void revisar(); };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", alVolver);
    const intervalo = setInterval(() => void revisar(), 5000);
    return () => {
      vivo.current = false;
      cicloSync.current += 1;
      clearInterval(intervalo);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", alVolver);
      if (temporizador.current) clearTimeout(temporizador.current);
      unsubDatos?.();
      unsubCatalogo?.();
    };
  }, [activa, aplicar, guardar, leerConflicto, fallo, intento]);

  /** Vuelve a empezar la sincronización desde cero (leer y, si hace falta, guardar). */
  const reintentar = useCallback(() => { reintentos.current = 0; setIntento(n => n + 1); }, []);

  return { estado, conflicto, resolver, detalle, reintentar };
}
