import { useEffect, useRef, type RefObject } from "react";
import { Platform, type GestureResponderEvent, type View } from "react-native";

/** Punto del gesto, en píxeles relativos a la esquina superior izquierda del área. */
export interface PuntoZoom { x: number; y: number }

/**
 * Pellizco con dos dedos, pellizco del touchpad y Ctrl/⌘ + rueda sobre un área (solo web).
 * El navegador ya no agranda toda la página: el área recibe `onZoom(factor, punto)`,
 * donde `factor` multiplica el zoom actual y `punto` es el lugar que debe quedar fijo.
 * Un dedo y la rueda sola siguen desplazando como siempre, salvo con `ruedaSola`
 * (el visor de fotos), donde la rueda sin tecla también hace zoom.
 *
 * En la app nativa no hay eventos del navegador: el pellizco llega por los toques de
 * React Native. Por eso el hook devuelve props para el mismo View del área
 * (`<View ref={area} {...gestos}>`); en web devuelve {}.
 */
export function useZoomGestos(area: RefObject<unknown>, onZoom: (factor: number, punto: PuntoZoom) => void, activo = true, ruedaSola = false): GestosNativos {
  const onZoomRef = useRef(onZoom);
  onZoomRef.current = onZoom;
  const nativos = useGestosNativos(area, onZoomRef, activo);
  useEffect(() => {
    if (Platform.OS !== "web" || !activo) return;
    const nodo = area.current as HTMLElement | null;
    if (!nodo || typeof nodo.addEventListener !== "function") return;
    const relativo = (clientX: number, clientY: number): PuntoZoom => {
      const caja = nodo.getBoundingClientRect();
      return { x: clientX - caja.left, y: clientY - caja.top };
    };
    // varios eventos por cuadro se juntan en uno: el lienzo se redibuja una vez por cuadro
    let pendiente: { factor: number; punto: PuntoZoom } | null = null;
    let cuadro = 0;
    const encolar = (factor: number, punto: PuntoZoom) => {
      if (!Number.isFinite(factor) || factor <= 0) return;
      pendiente = { factor: (pendiente?.factor ?? 1) * factor, punto };
      if (cuadro) return;
      cuadro = requestAnimationFrame(() => {
        cuadro = 0;
        const p = pendiente;
        pendiente = null;
        if (p && p.factor !== 1) onZoomRef.current(p.factor, p.punto);
      });
    };

    // Chrome, Edge y Firefox mandan el pellizco del touchpad como rueda con ctrlKey
    const alRodar = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || ruedaSola)) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      // el touchpad manda pasos chicos y seguidos; una muesca de rueda (~100) se limita a ±10 %
      encolar(Math.exp(-Math.max(-10, Math.min(10, delta)) * 0.01), relativo(e.clientX, e.clientY));
    };

    // Safari en Mac manda el pellizco del touchpad como gesturechange con su propia escala
    let escalaGesto = 1;
    const alIniciarGesto = (e: Event) => { e.preventDefault(); escalaGesto = 1; };
    const alCambiarGesto = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      encolar(g.scale / escalaGesto, relativo(g.clientX, g.clientY));
      escalaGesto = g.scale;
    };

    // teléfono: dos dedos
    let previo: { distancia: number; centro: PuntoZoom } | null = null;
    const medir = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      return { distancia: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), centro: relativo((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2) };
    };
    const alTocar = (e: TouchEvent) => { previo = e.touches.length === 2 ? medir(e) : null; };
    const alMoverDedos = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !previo) return;
      e.preventDefault();
      const actual = medir(e);
      if (previo.distancia > 0) encolar(actual.distancia / previo.distancia, actual.centro);
      previo = actual;
    };
    const alSoltar = (e: TouchEvent) => { if (e.touches.length < 2) previo = null; };

    nodo.addEventListener("wheel", alRodar, { passive: false });
    nodo.addEventListener("gesturestart", alIniciarGesto, { passive: false });
    nodo.addEventListener("gesturechange", alCambiarGesto, { passive: false });
    nodo.addEventListener("touchstart", alTocar, { passive: true });
    nodo.addEventListener("touchmove", alMoverDedos, { passive: false });
    nodo.addEventListener("touchend", alSoltar);
    nodo.addEventListener("touchcancel", alSoltar);
    return () => {
      if (cuadro) cancelAnimationFrame(cuadro);
      nodo.removeEventListener("wheel", alRodar);
      nodo.removeEventListener("gesturestart", alIniciarGesto);
      nodo.removeEventListener("gesturechange", alCambiarGesto);
      nodo.removeEventListener("touchstart", alTocar);
      nodo.removeEventListener("touchmove", alMoverDedos);
      nodo.removeEventListener("touchend", alSoltar);
      nodo.removeEventListener("touchcancel", alSoltar);
    };
  }, [area, activo, ruedaSola]);
  return nativos;
}

export interface GestosNativos {
  onTouchStart?: (e: GestureResponderEvent) => void;
  onTouchMove?: (e: GestureResponderEvent) => void;
  onTouchEnd?: (e: GestureResponderEvent) => void;
  onTouchCancel?: (e: GestureResponderEvent) => void;
}

/** Pellizco con dos dedos en Android/iOS, con los toques que llegan al View del área. */
function useGestosNativos(area: RefObject<unknown>, onZoomRef: { current: (factor: number, punto: PuntoZoom) => void }, activo: boolean): GestosNativos {
  const estado = useRef<{ origen: PuntoZoom; previo: { distancia: number; centro: PuntoZoom } | null; pendiente: number; cuadro: number }>(
    { origen: { x: 0, y: 0 }, previo: null, pendiente: 1, cuadro: 0 });
  const manejadores = useRef<GestosNativos | null>(null);
  if (Platform.OS === "web") return {};
  if (!manejadores.current) {
    const medir = (e: GestureResponderEvent) => {
      const [a, b] = e.nativeEvent.touches;
      const o = estado.current.origen;
      return {
        distancia: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
        centro: { x: (a.pageX + b.pageX) / 2 - o.x, y: (a.pageY + b.pageY) / 2 - o.y },
      };
    };
    const soltar = (e: GestureResponderEvent) => { if (e.nativeEvent.touches.length < 2) estado.current.previo = null; };
    manejadores.current = {
      onTouchStart: (e) => {
        if (e.nativeEvent.touches.length !== 2) return;
        // posición del área en pantalla, para dar el punto fijo relativo a ella
        (area.current as View | null)?.measureInWindow?.((x, y) => { estado.current.origen = { x, y }; });
        estado.current.previo = medir(e);
      },
      onTouchMove: (e) => {
        const st = estado.current;
        if (e.nativeEvent.touches.length !== 2) return;
        const actual = medir(e);
        if (!st.previo) { st.previo = actual; return; }
        if (st.previo.distancia > 0) st.pendiente *= actual.distancia / st.previo.distancia;
        st.previo = actual;
        if (st.cuadro) return;
        // cada cambio redibuja todo el lienzo: en el teléfono, a lo más uno cada 50 ms
        st.cuadro = setTimeout(() => {
          st.cuadro = 0;
          const f = st.pendiente;
          st.pendiente = 1;
          if (Number.isFinite(f) && f > 0 && f !== 1) onZoomRef.current(f, actual.centro);
        }, 50) as unknown as number;
      },
      onTouchEnd: soltar,
      onTouchCancel: soltar,
    };
  }
  return activo ? manejadores.current : {};
}
