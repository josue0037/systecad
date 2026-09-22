import { useCallback, useEffect, useRef } from "react";

interface Options {
  /** callback de un solo tap. Se dispara con un pequeño retraso para dar
   *  tiempo a que un segundo tap lo cancele y convierta en doble tap. */
  onSingleTap?: () => void;
  onDoubleTap: () => void;
  delay?: number;
  maxDistance?: number;
}

/** Detección de doble tap multiplataforma. Devuelve una función que se
 *  llama en cada tap (recibe opcionalmente x/y para exigir proximidad).
 *  Un solo tap se emite con un retraso de `delay` ms; si llega el segundo
 *  tap a tiempo se cancela el tap sencillo y se emite el doble. */
export function useDoubleTap({ onSingleTap, onDoubleTap, delay = 300, maxDistance = 40 }: Options) {
  const lastTap = useRef<{ time: number; x?: number; y?: number } | null>(null);
  const singleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onSingleRef = useRef(onSingleTap);
  const onDoubleRef = useRef(onDoubleTap);
  onSingleRef.current = onSingleTap;
  onDoubleRef.current = onDoubleTap;

  useEffect(() => () => {
    if (singleTimer.current) clearTimeout(singleTimer.current);
  }, []);

  return useCallback(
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
        lastTap.current = null;
        onDoubleRef.current();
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
    [delay, maxDistance]
  );
}
