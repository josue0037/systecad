import { useCallback, useEffect, useRef } from "react";

interface Options {
  /** callback de un solo tap. Se dispara con un pequeño retraso para dar
   *  tiempo a que un segundo tap lo cancele y convierta en doble tap. */
  onSingleTap?: () => void;
  onDoubleTap: () => void;
  delay?: number;
  /** retraso adicional antes de ejecutar la acción del doble tap. Da tiempo
   *  a que un arrastre que inicia justo después lo cancele (típico al
   *  "agarrar" un objeto con doble clic para moverlo). */
  doubleDelay?: number;
  maxDistance?: number;
}

/** Detección de doble tap multiplataforma. Devuelve `[trigger, cancel]`:
 *  `trigger` se llama en cada tap (recibe opcionalmente x/y para exigir
 *  proximidad). Un solo tap se emite con un retraso de `delay` ms; si llega
 *  el segundo tap a tiempo se cancela el tap sencillo y se programa el doble
 *  con un retraso extra `doubleDelay` que también anula si llega `cancel`.
 *  `cancel` anula las acciones pendientes y olvida el último tap: se usa
 *  cuando el gesto real resulta ser un arrastre, para que ni el tap retrasado
 *  ni la edición abran menús/formularios sin querer. */
export function useDoubleTap({ onSingleTap, onDoubleTap, delay = 300, doubleDelay = 300, maxDistance = 40 }: Options): [(x?: number, y?: number) => void, () => void] {
  const lastTap = useRef<{ time: number; x?: number; y?: number } | null>(null);
  const singleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doubleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onSingleRef = useRef(onSingleTap);
  const onDoubleRef = useRef(onDoubleTap);
  onSingleRef.current = onSingleTap;
  onDoubleRef.current = onDoubleTap;

  useEffect(() => () => {
    if (singleTimer.current) clearTimeout(singleTimer.current);
    if (doubleTimer.current) clearTimeout(doubleTimer.current);
  }, []);

  const cancel = useCallback(() => {
    if (singleTimer.current) {
      clearTimeout(singleTimer.current);
      singleTimer.current = null;
    }
    if (doubleTimer.current) {
      clearTimeout(doubleTimer.current);
      doubleTimer.current = null;
    }
    lastTap.current = null;
  }, []);

  const trigger = useCallback(
    (x?: number, y?: number) => {
      const now = Date.now();
      const prev = lastTap.current;
      const isSecondTap =
        prev &&
        now - prev.time < delay &&
        (x === undefined || y === undefined || prev.x === undefined || prev.y === undefined ||
          Math.hypot(x - prev.x, y - prev.y) < maxDistance);

      if (isSecondTap) {
        if (singleTimer.current) {
          clearTimeout(singleTimer.current);
          singleTimer.current = null;
        }
        if (doubleTimer.current) clearTimeout(doubleTimer.current);
        lastTap.current = null;
        doubleTimer.current = setTimeout(() => {
          doubleTimer.current = null;
          onDoubleRef.current();
        }, doubleDelay);
        return;
      }

      lastTap.current = { time: now, x, y };
      if (onSingleRef.current) {
        if (singleTimer.current) clearTimeout(singleTimer.current);
        singleTimer.current = setTimeout(() => {
          singleTimer.current = null;
          onSingleRef.current?.();
        }, delay);
      }
    },
    [delay, doubleDelay, maxDistance]
  );

  return [trigger, cancel];
}
