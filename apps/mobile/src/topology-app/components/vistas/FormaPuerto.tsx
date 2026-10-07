import React from 'react';
import { Circle, G, Line, Path, Rect } from 'react-native-svg';
import type { PuertoDibujo } from '@compuzells/core';

/** Colores de los conectores dibujados (no de los cables). */
export const TONOS = {
  positivo: '#E74C3C', negativo: '#3498DB', neutro: '#6B7280',
  metal: '#C0C4C8', metalOscuro: '#8A9097', tornillo: '#333333',
  plasticoNegro: '#17191D', hueco: '#3A3D42', poeOut: '#E8892B', rts: '#2D5A2D',
} as const;

const anilloPolaridad = (p: PuertoDibujo) =>
  p.polaridad === '+' ? TONOS.positivo : p.polaridad === '-' ? TONOS.negativo : TONOS.neutro;

function Borne({ p }: { p: PuertoDibujo }) {
  const cx = p.x + p.ancho / 2, cy = p.y + p.alto / 2;
  const verde = !p.polaridad && p.etiqueta.startsWith('RTS');
  return <G>
    <Rect x={p.x} y={p.y} width={p.ancho} height={p.alto} rx={2} fill={verde ? TONOS.rts : TONOS.metal}
      stroke={anilloPolaridad(p)} strokeWidth={2} />
    <Circle cx={cx} cy={cy} r={4.5} fill={TONOS.tornillo} />
    <Line x1={cx - 3} y1={cy} x2={cx + 3} y2={cy} stroke={TONOS.metalOscuro} strokeWidth={1.2} />
  </G>;
}

function Rj45({ p }: { p: PuertoDibujo }) {
  const { x, y, ancho, alto } = p;
  return <G>
    {p.poe === 'out' && <Rect x={x - 3} y={y - 3} width={ancho + 6} height={alto + 6} rx={3} fill={TONOS.poeOut} />}
    <Rect x={x} y={y} width={ancho} height={alto} rx={2} fill={TONOS.plasticoNegro} stroke="#A0A4AA" strokeWidth={1} />
    <Path d={`M${x + 5} ${y + 5} H${x + ancho - 5} V${y + alto - 7} H${x + ancho / 2 + 4} V${y + alto - 4} H${x + ancho / 2 - 4} V${y + alto - 7} H${x + 5} Z`}
      fill={TONOS.hueco} />
    <Rect x={x + 7} y={y + 5} width={ancho - 14} height={2} fill="#C9A227" />
  </G>;
}

function Sfp({ p }: { p: PuertoDibujo }) {
  const { x, y, ancho, alto } = p;
  return <G>
    <Rect x={x} y={y} width={ancho} height={alto} rx={1} fill="#B7BCC2" stroke="#7D838A" strokeWidth={1} />
    <Rect x={x + 4} y={y + 6} width={ancho - 8} height={alto - 12} fill={TONOS.plasticoNegro} />
  </G>;
}

function Jack({ p }: { p: PuertoDibujo }) {
  const cx = p.x + p.ancho / 2, cy = p.y + p.alto / 2;
  return <G>
    <Circle cx={cx} cy={cy} r={p.ancho / 2} fill="#1E2024" stroke="#8A9097" strokeWidth={2} />
    <Circle cx={cx} cy={cy} r={3} fill="#BBBBBB" />
  </G>;
}

function Generico({ p }: { p: PuertoDibujo }) {
  return <Rect x={p.x} y={p.y} width={p.ancho} height={p.alto} rx={4} fill="#2B2F36" stroke={anilloPolaridad(p)} strokeWidth={2} />;
}

/** Conector dibujado según su familia, en coordenadas del plano. */
export default function FormaPuerto({ p }: { p: PuertoDibujo }) {
  switch (p.forma) {
    case 'borne': return <Borne p={p} />;
    case 'rj45': return <Rj45 p={p} />;
    case 'sfp': return <Sfp p={p} />;
    case 'jack': return <Jack p={p} />;
    default: return <Generico p={p} />;
  }
}
