/**
 * Cuentas del visor de fotos: zoom y desplazamiento sin que la foto se salga del recuadro.
 * Coordenadas con origen en el centro del recuadro; la foto se dibuja ajustada (contain)
 * y después se le aplica translate(x, y) y scale(escala) desde su centro.
 */
export interface Tamano { ancho: number; alto: number }
export interface Punto { x: number; y: number }
export interface VistaFoto { escala: number; x: number; y: number }

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 5;
/** Zoom del doble toque y paso de los botones. */
export const ZOOM_DOBLE = 2.5;
export const PASO_ZOOM = 1.5;
export const VISTA_INICIAL: VistaFoto = { escala: 1, x: 0, y: 0 };

/** Tamaño en pantalla de la foto ajustada al recuadro sin deformarla. Sin medidas de la foto, ocupa el recuadro. */
export function ajustada(foto: Tamano | null, caja: Tamano): Tamano {
  if (!foto || foto.ancho <= 0 || foto.alto <= 0) return caja;
  const f = Math.min(caja.ancho / foto.ancho, caja.alto / foto.alto);
  return { ancho: foto.ancho * f, alto: foto.alto * f };
}

const limitarEje = (t: number, mostrado: number, caja: number) => {
  const margen = Math.max(0, (mostrado - caja) / 2);
  return Math.min(margen, Math.max(-margen, t)) || 0; // sin -0
};

/** Recorta el desplazamiento para que no quede espacio vacío del lado que ya se terminó la foto. */
export function limitar(v: VistaFoto, mostrada: Tamano, caja: Tamano): VistaFoto {
  const escala = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.escala));
  return {
    escala,
    x: limitarEje(v.x, mostrada.ancho * escala, caja.ancho),
    y: limitarEje(v.y, mostrada.alto * escala, caja.alto),
  };
}

/** Multiplica el zoom dejando fijo el punto indicado (relativo al centro del recuadro). */
export function zoomEn(v: VistaFoto, factor: number, punto: Punto, mostrada: Tamano, caja: Tamano): VistaFoto {
  const escala = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.escala * factor));
  const r = escala / v.escala;
  return limitar({ escala, x: punto.x - (punto.x - v.x) * r, y: punto.y - (punto.y - v.y) * r }, mostrada, caja);
}

export function mover(v: VistaFoto, dx: number, dy: number, mostrada: Tamano, caja: Tamano): VistaFoto {
  return limitar({ ...v, x: v.x + dx, y: v.y + dy }, mostrada, caja);
}

/** Doble toque: acerca al punto tocado o, si ya hay zoom, vuelve a ver la foto completa. */
export function alternar(v: VistaFoto, punto: Punto, mostrada: Tamano, caja: Tamano): VistaFoto {
  return v.escala > ZOOM_MIN ? VISTA_INICIAL : zoomEn(v, ZOOM_DOBLE / v.escala, punto, mostrada, caja);
}
