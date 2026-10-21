import React from 'react';
import { Circle, G, Line, Path, Rect } from 'react-native-svg';
import type { PuertoDibujo } from '@compuzells/core';

/** Colores de los conectores dibujados (no de los cables). */
export const TONOS = {
  positivo: '#E74C3C', negativo: '#111827', neutro: '#6B7280',
  metal: '#C0C4C8', metalOscuro: '#8A9097', tornillo: '#333333',
  plasticoNegro: '#17191D', hueco: '#3A3D42', poeOut: '#E8892B', rts: '#2D5A2D',
  apc: '#16A34A', upc: '#2563EB',
} as const;

const anilloPolaridad = (p: PuertoDibujo) =>
  p.polaridad === '+' ? TONOS.positivo : p.polaridad === '-' ? TONOS.negativo : TONOS.neutro;

function Borne({ p }: { p: PuertoDibujo }) {
  const cx = p.x + p.ancho / 2, cy = p.y + p.alto / 2;
  const verde = !p.polaridad && p.etiqueta.startsWith('RTS');
  if (p.cara === 'arriba' && p.polaridad) return <G>
    <Circle cx={cx} cy={cy} r={p.ancho / 2} fill={anilloPolaridad(p)} stroke="#AAB1B8" strokeWidth={2} />
    <Circle cx={cx} cy={cy} r={5} fill="#B8A078" stroke="#665C4F" strokeWidth={1} />
    <Circle cx={cx} cy={cy} r={2} fill="#5B5041" />
  </G>;
  return <G>
    <Rect x={p.x} y={p.y} width={p.ancho} height={p.alto} rx={2} fill={verde ? TONOS.rts : TONOS.metal}
      stroke={anilloPolaridad(p)} strokeWidth={2} />
    <Circle cx={cx} cy={cy} r={4.5} fill={TONOS.tornillo} />
    <Line x1={cx - 3} y1={cy} x2={cx + 3} y2={cy} stroke={TONOS.metalOscuro} strokeWidth={1.2} />
  </G>;
}

function Rj45({ p }: { p: PuertoDibujo }) {
  const { x, y, ancho, alto } = p;
  if (p.genero === 'macho') return <G>
    <Rect x={x + 2} y={y + 2} width={ancho - 4} height={alto - 4} rx={3} fill="#E8EDF1" stroke="#96A4AE" strokeWidth={1.5} />
    <Rect x={x + 6} y={y + 4} width={ancho - 12} height={alto - 8} rx={2} fill="#5D6872" />
    {Array.from({ length: 6 }, (_, i) => <Line key={i} x1={x + 7 + i * 2.5} y1={y + 5}
      x2={x + 7 + i * 2.5} y2={y + 12} stroke="#D9AE47" strokeWidth={1.5} />)}
  </G>;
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
  if (p.forma === 'rpsma') {
    const cx = p.x + p.ancho / 2, cy = p.y + p.alto / 2;
    return <G>
      <Circle cx={cx} cy={cy} r={p.ancho / 2} fill="#B89A5A" stroke="#76673E" strokeWidth={2} />
      <Circle cx={cx} cy={cy} r={3} fill="#5B5041" />
    </G>;
  }
  if (p.forma === 'mc4') return <G>
    <Rect x={p.x + 2} y={p.y} width={p.ancho - 4} height={p.alto} rx={5} fill="#21282F" stroke={anilloPolaridad(p)} strokeWidth={2} />
    <Rect x={p.x} y={p.y + 6} width={p.ancho} height={p.alto - 12} rx={2} fill="#343B43" />
  </G>;
  if (p.forma === 'ac') return <G>{Array.from({ length: p.contactosCa ?? 1 }, (_, contacto) => {
    const y = p.y + contacto * 24;
    return <G key={contacto}>
      <Rect x={p.x} y={y} width={p.ancho} height={21} rx={3} fill="#272D34" stroke="#909AA4" strokeWidth={2} />
      {[5, 11, 17].map((dy, i) => <Circle key={dy} cx={p.x + p.ancho / 2 + (i === 1 ? -4 : 0)} cy={y + dy} r={2} fill="#AEB8C1" />)}
    </G>;
  })}</G>;
  if (p.forma === 'usb') return <G>
    <Rect x={p.x} y={p.y} width={p.ancho} height={p.alto} rx={2} fill="#A7B1B9" stroke="#2A3037" strokeWidth={2} />
    <Rect x={p.x + 3} y={p.y + 3} width={p.ancho - 6} height={p.alto - 6} fill="#252D35" />
  </G>;
  if (p.forma === 'optico') {
    // adaptador SC: verde si es APC, azul si es UPC (el mismo código de color que en campo)
    const color = p.pulido === 'APC' ? TONOS.apc : p.pulido === 'UPC' ? TONOS.upc : '#6B7280';
    return <G>
      <Rect x={p.x} y={p.y} width={p.ancho} height={p.alto} rx={2} fill={color} stroke="#0F172A" strokeWidth={1} />
      <Rect x={p.x + p.ancho / 2 - 3} y={p.y + 4} width={6} height={p.alto - 8} rx={1} fill="#F8FAFC" />
    </G>;
  }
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
