import React, { createContext, useContext } from "react";
import { View } from "react-native";
import Svg from "react-native-svg";

/** Parte del lienzo que se dibuja en la app nativa, en unidades del lienzo, con el zoom actual. */
export interface VentanaLienzo { x: number; y: number; w: number; h: number; zoom: number }

/**
 * En la app nativa (Android), react-native-svg pinta cada <Svg> en un mapa de bits del tamaño
 * de la vista, sin importar el zoom ni cuánto se ve en pantalla. Las capas de cables medían
 * todo el lienzo: en el ejemplo (2700 × 8500) eran mapas de bits de ~5400 × 17000 px, cientos
 * de MB cada uno, y Android cerraba la app al abrirlo.
 *
 * El lienzo pone aquí la parte que se ve más un margen. Sin ventana (web) se dibuja como siempre.
 */
export const VentanaSvg = createContext<VentanaLienzo | null>(null);

interface Props {
  /** Tamaño completo de la capa, en unidades del lienzo (lo que mide sin ventana). */
  width: number;
  height: number;
  children?: React.ReactNode;
}

/**
 * <Svg> que cubre el lienzo. Con ventana, el mapa de bits mide solo la parte visible a
 * resolución de pantalla: el Svg mide ventana × zoom px, el viewBox lleva las coordenadas del
 * lienzo y la vista se encoge 1/zoom para que, dentro del lienzo escalado, quede en su lugar.
 */
export default function SvgLienzo({ width, height, children }: Props) {
  const ventana = useContext(VentanaSvg);
  if (!ventana) return <Svg pointerEvents="none" width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }}>{children}</Svg>;
  const x = Math.max(0, Math.min(ventana.x, width)), y = Math.max(0, Math.min(ventana.y, height));
  const w = Math.max(0, Math.min(ventana.w, width - x)), h = Math.max(0, Math.min(ventana.h, height - y));
  const z = ventana.zoom > 0 ? ventana.zoom : 1;
  const ancho = Math.max(1, Math.ceil(w * z)), alto = Math.max(1, Math.ceil(h * z));
  return <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: ancho, height: alto, transform: [{ scale: 1 / z }], transformOrigin: "0 0" }}>
    <Svg width={ancho} height={alto} viewBox={`${x} ${y} ${ancho / z} ${alto / z}`} preserveAspectRatio="none">{children}</Svg>
  </View>;
}

/** Parte del lienzo que conviene dibujar: la que se ve más medio campo de visión por lado. */
export function ventanaVisible(scroll: { x: number; y: number }, vista: { w: number; h: number }, zoom: number, lienzo: { w: number; h: number }): VentanaLienzo {
  const vw = vista.w / zoom, vh = vista.h / zoom;
  const x0 = Math.max(0, scroll.x / zoom - vw / 2), y0 = Math.max(0, scroll.y / zoom - vh / 2);
  return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(Math.min(lienzo.w - x0, vw * 2)), h: Math.ceil(Math.min(lienzo.h - y0, vh * 2)), zoom };
}

/** ¿La parte visible sigue dentro de la ventana con al menos un cuarto de campo de margen (o el borde del lienzo)? */
export function ventanaSirve(v: VentanaLienzo | null, scroll: { x: number; y: number }, vista: { w: number; h: number }, zoom: number, lienzo: { w: number; h: number }) {
  if (!v || v.zoom !== zoom) return false;
  const vw = vista.w / zoom, vh = vista.h / zoom, mx = vw / 4, my = vh / 4;
  const x0 = scroll.x / zoom, y0 = scroll.y / zoom, x1 = x0 + vw, y1 = y0 + vh;
  const okIzq = v.x <= 0 || x0 - v.x >= mx, okArr = v.y <= 0 || y0 - v.y >= my;
  const okDer = v.x + v.w >= lienzo.w - 1 || v.x + v.w - x1 >= mx, okAba = v.y + v.h >= lienzo.h - 1 || v.y + v.h - y1 >= my;
  return okIzq && okArr && okDer && okAba;
}
