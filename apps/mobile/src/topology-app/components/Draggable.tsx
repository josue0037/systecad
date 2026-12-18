import React, { createContext, useContext, useEffect, useRef } from "react";
import { StyleSheet, PanResponder, Animated } from "react-native";
import { useDoubleTap } from "../utils/useDoubleTap";

/** Zoom del lienzo donde vive el objeto: el dedo se mueve en pixeles de pantalla y el objeto en
 *  unidades del lienzo, así que el desplazamiento se divide entre el zoom para que siga al dedo. */
export const EscalaLienzo = createContext(1);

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
 *  contenido hijo. Un movimiento pequeño se interpreta como tap(s); un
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

  const [triggerTap, cancelTaps] = useDoubleTap({
    onSingleTap: () => onTapRef.current?.(),
    onDoubleTap: () => onDoubleTapRef.current?.(),
  });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => captureTap && !bloqueadoRef.current,
      onMoveShouldSetPanResponder: (_, g) => !bloqueadoRef.current && g.numberActiveTouches < 2 && (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4),
      onPanResponderGrant: (_, g) => {
        dragging.current = false;
        multitoque.current = false;
        startPos.current = { x: (pan.x as any)._value, y: (pan.y as any)._value };
        grantDelta.current = { dx: g.dx, dy: g.dy };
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
          const { pageX, pageY } = evt.nativeEvent;
          triggerTap(pageX, pageY);
          return;
        }
        dragging.current = false;
        onMoveRef.current?.(nx, ny);
        onDropRef.current?.(nx, ny);
      },
      onPanResponderTerminate: () => {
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
      style={[styles.wrap, bloqueado && styles.fijo, { transform: pan.getTranslateTransform(), zIndex }]}
      {...panResponder.panHandlers}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // userSelect evita que el navegador seleccione el texto/icono del hijo
  // al pulsarlo, cosa que "roba" el gesto e impide arrastrar el elemento.
  // touchAction none: en el teléfono el navegador no toma el gesto como
  // desplazamiento del lienzo (eso cancelaba el arrastre y el objeto regresaba)
  wrap: { position: "absolute", userSelect: "none", touchAction: "none" } as any,
  // Bloqueado no se arrastra: el dedo desplaza el lienzo como en cualquier página.
  fijo: { touchAction: "pan-x pan-y" } as any,
});
