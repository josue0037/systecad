import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { StyleSheet, PanResponder, Animated, Platform, Vibration, type GestureResponderEvent } from "react-native";
import { useDoubleTap } from "../utils/useDoubleTap";

/** Zoom del lienzo donde vive el objeto: el dedo se mueve en pixeles de pantalla y el objeto en
 *  unidades del lienzo, así que el desplazamiento se divide entre el zoom para que siga al dedo. */
export const EscalaLienzo = createContext(1);

/** En la app nativa el lienzo se desplaza con ScrollView nativos: mientras un objeto va levantado
 *  hay que apagarlos para que el dedo mueva el objeto y no el lienzo. En web no hace falta. */
export const BloqueoDesplazamiento = createContext<(bloquear: boolean) => void>(() => {});

/** Cuánto hay que dejar el dedo quieto sobre un objeto para levantarlo y poder moverlo.
 *  Es menos que la presión larga de un borne (500 ms) para que el objeto se levante antes. */
export const ESPERA_LEVANTAR_MS = 350;
/** Si el dedo se mueve más que esto antes de la espera, el gesto es recorrer el lienzo. */
const TOLERANCIA_LEVANTAR = 10;

interface Props {
  x: number;
  y: number;
  onMove: (x: number, y: number) => void;
  /** tap sencillo (ej. seleccionar origen/destino en modo conectar) */
  onTap?: () => void;
  /** doble tap → abre la edición del objeto */
  onDoubleTap?: () => void;
  /** comienza un arrastre real: conviene cancelar taps pendientes (para que
   *  un clic previo no abra menús/burbujas) y cerrar menús abiertos */
  onDragStart?: () => void;
  /** posición viva durante el arrastre (para resaltar zonas de drop) */
  onDragMove?: (x: number, y: number) => void;
  /** se dispara al soltar un arrastre real, con las coordenadas finales
   *  (para decidir si el objeto "cae" dentro de un edificio/contenedor) */
  onDrop?: (x: number, y: number) => void;
  /** se dispara si el gesto de arrastre se cancela (p. ej. lo roba otro
   *  gesto del sistema): permite limpiar el resaltado de zonas de drop */
  onDragCancel?: () => void;
  children: React.ReactNode;
  zIndex?: number;
  /** Las cajas tienen hijos pulsables; ellos deben recibir el tap inicial. */
  captureTap?: boolean;
  /** Solo para ver (lienzo de ejemplo): no se arrastra, pero los taps siguen funcionando. */
  bloqueado?: boolean;
}

/** Da posicionamiento absoluto + arrastre + tap/doble tap a cualquier
 *  contenido hijo.
 *
 *  Con el dedo, el objeto se mueve solo después de dejarlo presionado un momento
 *  (ESPERA_LEVANTAR_MS): se "levanta" (sombra y una vibración corta) y entonces sigue al dedo.
 *  Deslizar sin esperar recorre el lienzo como en cualquier página, aunque empiece encima de
 *  un equipo. Con el ratón se arrastra de inmediato, como siempre.
 * Un movimiento pequeño se interpreta como tap(s); un
 *  movimiento real reposiciona el elemento en el lienzo y al soltar
 *  notifica en qué coordenadas quedó (onDrop) para poder contenerlo.
 *
 *  El movimiento se mide SIEMPRE desde la primera pulsación del gesto
 *  (gestureState.x0/y0), aunque el responder se conceda más tarde, para
 *  que arrastrar un elemento que tiene un hijo pulsable (p. ej. el
 *  encabezado de una caja con su propio TouchableOpacity) no se confunda
 *  con un tap y abra menús sin querer. */
export default function Draggable({ x, y, onMove, onTap, onDoubleTap, onDragStart, onDragMove, onDrop, onDragCancel, children, zIndex, captureTap = true, bloqueado = false }: Props) {
  const pan = useRef(new Animated.ValueXY({ x, y })).current;
  const escala = useContext(EscalaLienzo);
  const escalaRef = useRef(escala);
  escalaRef.current = escala > 0 ? escala : 1;
  const dragging = useRef(false);
  const startPos = useRef({ x, y });
  // desplazamiento del gesto YA consumido cuando el responder se concedió
  // (difiere de 0 si un hijo capturó la pulsación antes y luego cedió el
  // responder por movimiento). Se resta en cada evento para medir desde
  // el origen real de la pulsación.
  const grantDelta = useRef({ dx: 0, dy: 0 });
  // con dos dedos el gesto es pellizco del lienzo, no arrastre del objeto
  const multitoque = useRef(false);
  const bloquearDesplazamiento = useContext(BloqueoDesplazamiento);
  const bloquearRef = useRef(bloquearDesplazamiento);
  bloquearRef.current = bloquearDesplazamiento;

  // ---- presión larga (solo con el dedo) ----
  // levantado: el objeto ya se puede mover; se ve con sombra
  const [levantado, setLevantado] = useState(false);
  const armado = useRef(false);
  const espera = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const toqueActivo = useRef(false);
  const finToque = useRef(0);
  const nodo = useRef<any>(null);
  // se levantó en este gesto (aunque el dedo ya se haya soltado): al soltar no cuenta como tap
  const levantoEnGesto = useRef(false);
  const origenDedo = useRef({ x: 0, y: 0 });
  /** El gesto viene de un dedo (en nativo siempre). En web el ratón no manda touchstart; tras
   *  soltar el dedo el navegador aún puede mandar eventos de ratón, por eso el margen. */
  const esTactil = () => Platform.OS !== "web" || toqueActivo.current || Date.now() - finToque.current < 700;
  const cancelarEspera = () => {
    if (espera.current) { clearTimeout(espera.current.timer); espera.current = null; }
  };
  const desarmar = () => {
    cancelarEspera();
    if (!armado.current) return;
    armado.current = false;
    setLevantado(false);
    bloquearRef.current(false);
  };
  const armar = () => {
    espera.current = null;
    if (bloqueadoRef.current || armado.current) return;
    armado.current = true;
    levantoEnGesto.current = true;
    setLevantado(true);
    bloquearRef.current(true);
    try {
      if (Platform.OS === "web") (globalThis as any).navigator?.vibrate?.(15);
      else Vibration.vibrate(15);
    } catch { /* sin vibración: la sombra basta */ }
  };
  useEffect(() => () => { cancelarEspera(); if (armado.current) bloquearRef.current(false); }, []);

  // Refs para que el PanResponder (creado una vez) siempre llame a los
  // handlers más recientes sin quedar con valores de la primera renderizada.
  const onMoveRef = useRef(onMove);
  const onTapRef = useRef(onTap);
  const onDoubleTapRef = useRef(onDoubleTap);
  const onDragStartRef = useRef(onDragStart);
  const onDragMoveRef = useRef(onDragMove);
  const onDropRef = useRef(onDrop);
  const onDragCancelRef = useRef(onDragCancel);
  onMoveRef.current = onMove;
  onTapRef.current = onTap;
  onDoubleTapRef.current = onDoubleTap;
  onDragStartRef.current = onDragStart;
  onDragMoveRef.current = onDragMove;
  onDropRef.current = onDrop;
  onDragCancelRef.current = onDragCancel;
  const bloqueadoRef = useRef(bloqueado);
  bloqueadoRef.current = bloqueado;

  // Si la posición cambia desde el store (ej. se contiene dentro de una caja)
  // sin arrastre activo, sincronizamos el valor animado.
  useEffect(() => {
    if (!dragging.current) pan.setValue({ x, y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y]);

  // En web el navegador desplaza la página con el dedo (touch-action pan-x pan-y). Una vez
  // levantado el objeto, cada touchmove se cancela para que el dedo lo mueva a él; como el dedo
  // estuvo quieto durante la espera, el navegador aún no empezó a desplazar y lo permite.
  // También se evita el menú del sistema que Chrome abre al dejar presionado.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = nodo.current as HTMLElement | null;
    if (!el || typeof el.addEventListener !== "function") return;
    const alMover = (e: TouchEvent) => { if (armado.current && e.cancelable) e.preventDefault(); };
    const sinMenu = (e: Event) => { if (esTactil()) e.preventDefault(); };
    el.addEventListener("touchmove", alMover, { passive: false });
    el.addEventListener("contextmenu", sinMenu);
    return () => { el.removeEventListener("touchmove", alMover); el.removeEventListener("contextmenu", sinMenu); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Punto del dedo en la página. En web onTouch* trae el evento del navegador: el punto va en touches. */
  const puntoDedo = (e: GestureResponderEvent) => {
    const n: any = e.nativeEvent;
    const t = n.touches?.[0] ?? n.changedTouches?.[0];
    return { x: Number(n.pageX ?? t?.pageX ?? 0), y: Number(n.pageY ?? t?.pageY ?? 0) };
  };
  const alTocar = (e: GestureResponderEvent) => {
    toqueActivo.current = true;
    const toques = e.nativeEvent.touches?.length ?? 1;
    if (bloqueadoRef.current || toques > 1) { desarmar(); return; }
    if (armado.current || espera.current) return;
    levantoEnGesto.current = false;
    const punto = puntoDedo(e);
    origenDedo.current = punto;
    espera.current = { timer: setTimeout(armar, ESPERA_LEVANTAR_MS), ...punto };
  };
  const alMoverDedo = (e: GestureResponderEvent) => {
    const p = espera.current;
    if (!p) return;
    if ((e.nativeEvent.touches?.length ?? 1) > 1) { cancelarEspera(); return; }
    const { x, y } = puntoDedo(e);
    if (Math.hypot(x - p.x, y - p.y) > TOLERANCIA_LEVANTAR) cancelarEspera();
  };
  const alSoltarDedo = (e: GestureResponderEvent) => {
    if ((e.nativeEvent.touches?.length ?? 0) > 0) return;
    toqueActivo.current = false;
    finToque.current = Date.now();
    cancelarEspera();
    // si no llegó a moverse, el objeto se "baja" aquí; si se movió, al soltar el arrastre
    if (!dragging.current) desarmar();
  };

  const [triggerTap, cancelTaps] = useDoubleTap({
    onSingleTap: () => onTapRef.current?.(),
    onDoubleTap: () => onDoubleTapRef.current?.(),
  });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => captureTap && !bloqueadoRef.current,
      // Con el dedo solo se toma el gesto si el objeto ya está levantado; en fase de captura,
      // para ganarle a los hijos pulsables (bornes, encabezado de la caja).
      onMoveShouldSetPanResponderCapture: (_, g) => !bloqueadoRef.current && esTactil() && armado.current && g.numberActiveTouches < 2,
      onMoveShouldSetPanResponder: (_, g) => !bloqueadoRef.current && g.numberActiveTouches < 2 &&
        (esTactil() ? armado.current : (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4)),
      // levantado, ningún otro (ni el desplazamiento del lienzo) se queda con el gesto
      onPanResponderTerminationRequest: () => !armado.current,
      // en nativo el ScrollView debe poder desplazar mientras el objeto no esté levantado;
      // al levantarlo se apaga con BloqueoDesplazamiento
      onShouldBlockNativeResponder: () => Platform.OS === "web",
      onPanResponderGrant: (_, g) => {
        dragging.current = false;
        multitoque.current = false;
        startPos.current = { x: (pan.x as any)._value, y: (pan.y as any)._value };
        // levantado: se mide desde donde se apoyó el dedo, así el objeto sigue al dedo desde el
        // primer movimiento (el gesto cuenta desde que se concede y perdería ese primer tramo)
        grantDelta.current = armado.current && (g.moveX || g.moveY)
          ? { dx: g.dx - (g.moveX - origenDedo.current.x), dy: g.dy - (g.moveY - origenDedo.current.y) }
          : { dx: g.dx, dy: g.dy };
        // el responder se concedió porque el gesto se movió (robado por
        // movimiento): los taps/doble tap pendientes del gesto anterior deben
        // anularse YA, no cuando el primer move muestre desplazamiento neto
        // (el grant consume `g.dx` y el move inicial viene con tx≈0, con lo
        // que el timer del doble tap podría dispararse antes que la cancelación)
        cancelTaps();
        onDragStartRef.current?.();
      },
      onPanResponderMove: (_, g) => {
        if (multitoque.current || g.numberActiveTouches > 1) {
          if (!multitoque.current) { multitoque.current = true; cancelTaps(); pan.setValue({ ...startPos.current }); }
          return;
        }
        // con el dedo y sin levantar, el objeto no se mueve: el gesto es recorrer el lienzo
        if (esTactil() && !armado.current) return;
        const tx = (g.dx - grantDelta.current.dx) / escalaRef.current;
        const ty = (g.dy - grantDelta.current.dy) / escalaRef.current;
        // un arrastre real empieza: marcamos estado y avisamos hacia arriba
        if (!dragging.current && (Math.abs(tx) * escalaRef.current > 4 || Math.abs(ty) * escalaRef.current > 4)) {
          dragging.current = true;
        }
        // el lienzo empieza en (0, 0): más a la izquierda o arriba el objeto se perdería
        const nx = Math.max(0, startPos.current.x + tx);
        const ny = Math.max(0, startPos.current.y + ty);
        pan.setValue({ x: nx, y: ny });
        // el hover/resaltado solo importa una vez que el gesto ya es un
        // arrastre real (evita resaltar cajas con un simple tap)
        if (dragging.current) onDragMoveRef.current?.(nx, ny);
      },
      onPanResponderRelease: (evt, g) => {
        const fueLevantado = levantoEnGesto.current;
        levantoEnGesto.current = false;
        desarmar();
        if (multitoque.current) {
          multitoque.current = false;
          dragging.current = false;
          pan.setValue({ ...startPos.current });
          onDragCancelRef.current?.();
          return;
        }
        const tx = (g.dx - grantDelta.current.dx) / escalaRef.current;
        const ty = (g.dy - grantDelta.current.dy) / escalaRef.current;
        const nx = Math.max(0, startPos.current.x + tx);
        const ny = Math.max(0, startPos.current.y + ty);
        const moved = Math.hypot(tx, ty) * escalaRef.current; // en pixeles de pantalla
        // un micro-movimiento (p. ej. un tap con wobble) se trata como tap
        // para no contener objetos accidentalmente
        if (!dragging.current || moved < 12) {
          // un arrastre que no llegó a serlo: el objeto vuelve a su lugar y quien seguía el
          // arrastre (resaltado de cajas, cables en vivo) lo suelta
          if (dragging.current) {
            pan.setValue({ ...startPos.current });
            onDragCancelRef.current?.();
          }
          dragging.current = false;
          // levantarlo y soltarlo sin moverlo no es un tap: no abre menús
          if (fueLevantado) return;
          const { pageX, pageY } = evt.nativeEvent;
          triggerTap(pageX, pageY);
          return;
        }
        dragging.current = false;
        onMoveRef.current?.(nx, ny);
        onDropRef.current?.(nx, ny);
      },
      onPanResponderTerminate: () => {
        desarmar();
        dragging.current = false;
        // el gesto se canceló: volvemos a donde empezó la posición y
        // limpiamos el resaltado de zonas de drop
        pan.setValue({ x: startPos.current.x, y: startPos.current.y });
        onDragCancelRef.current?.();
      },
    })
  ).current;

  return (
    <Animated.View
      ref={nodo}
      style={[styles.wrap, bloqueado && styles.fijo, levantado && styles.levantado, { transform: pan.getTranslateTransform(), zIndex: levantado ? Math.max(zIndex ?? 0, 50) : zIndex }]}
      onTouchStart={alTocar}
      onTouchMove={alMoverDedo}
      onTouchEnd={alSoltarDedo}
      onTouchCancel={alSoltarDedo}
      {...panResponder.panHandlers}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // userSelect evita que el navegador seleccione el texto/icono del hijo
  // al pulsarlo, cosa que "roba" el gesto e impide arrastrar el elemento.
  // touchAction pan-x pan-y: deslizar el dedo sobre un objeto recorre el lienzo; al levantarlo
  // (presión larga) los touchmove se cancelan y el navegador ya no desplaza. Sin callout ni lupa.
  wrap: { position: "absolute", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", touchAction: "pan-x pan-y" } as any,
  // Bloqueado no se arrastra: el dedo desplaza el lienzo como en cualquier página.
  fijo: { touchAction: "pan-x pan-y" } as any,
  // levantado: se despega del lienzo con una sombra azul mientras se mueve
  levantado: { opacity: 0.92, boxShadow: "0 12px 28px rgba(37, 99, 235, 0.45)", borderRadius: 8 } as any,
});
