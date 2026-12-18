import { useEffect, useState } from "react";

/**
 * El valor, pero solo cuando deja de cambiar `ms` milisegundos. Para buscadores:
 * se filtra una vez al terminar de escribir y no con cada letra. Vacío se aplica al instante.
 */
export function useEsperado<T>(valor: T, ms = 250): T {
  const [esperado, setEsperado] = useState(valor);
  useEffect(() => {
    if (valor === "" || valor === esperado) { setEsperado(valor); return; }
    const t = setTimeout(() => setEsperado(valor), ms);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor, ms]);
  return esperado;
}
