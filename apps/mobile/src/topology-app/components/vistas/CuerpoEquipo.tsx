import React from 'react';
import { Circle, Defs, G, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { FichaModelo, PlanoVista } from '@compuzells/core';
import FormaPuerto from './FormaPuerto';

const FUENTE = 'Arial';
const MONO = 'Courier New';

function Aletas({ x, alto }: { x: number; alto: number }) {
  return <G>{Array.from({ length: Math.floor(alto / 6) }, (_, i) =>
    <Rect key={i} x={x} y={14 + i * 6} width={8} height={3.5} rx={1} fill={i % 2 ? '#5A5F66' : '#3F4349'} />)}</G>;
}

/** Controlador MPPT: carcasa blanca con disipador, módulo azul con LCD,
 *  LEDs y botones, franja del modelo y bornera de tornillo debajo. */
function Mppt({ ficha, plano, pantalla }: { ficha: FichaModelo; plano: PlanoVista; pantalla?: string }) {
  const { carcasa: c, modulo: m, pantalla: lcd, franja: f, bornera: b } = plano;
  return <G>
    <Defs>
      <LinearGradient id="vista-caja-clara" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FBFCFD" /><Stop offset="1" stopColor="#E3E7EC" />
      </LinearGradient>
    </Defs>
    <Aletas x={c.x - 8} alto={c.alto - 20} /><Aletas x={c.x + c.ancho} alto={c.alto - 20} />
    <Rect x={c.x} y={c.y} width={c.ancho} height={c.alto} rx={14} fill="url(#vista-caja-clara)" stroke="#C5CDD6" strokeWidth={2} />
    <SvgText x={plano.ancho / 2} y={24} textAnchor="middle" fontFamily={FUENTE} fontStyle="italic" fontWeight="700" fontSize={14} fill="#1A3A6E">{ficha.marca ?? ''}</SvgText>
    {m && <Rect x={m.x} y={m.y} width={m.ancho} height={m.alto} rx={8} fill="#4B5F9E" />}
    {lcd && <G>
      <Rect x={lcd.x - 4} y={lcd.y - 4} width={lcd.ancho + 8} height={lcd.alto + 8} rx={6} fill="#1E3A5F" />
      <Rect x={lcd.x} y={lcd.y} width={lcd.ancho} height={lcd.alto} rx={3} fill="#A8C4D8" />
      <SvgText x={lcd.x + lcd.ancho / 2} y={lcd.y + lcd.alto / 2 + 8} textAnchor="middle" fontFamily={MONO} fontWeight="700" fontSize={22} fill="#0A1A2A">{pantalla ?? '—'}</SvgText>
    </G>}
    {plano.leds.map(l => <SvgText key={l.id} x={l.x} y={l.y + 15} textAnchor="middle" fontFamily={FUENTE} fontSize={7} fontWeight="700" fill="#E8ECFF">{l.nombre}</SvgText>)}
    {plano.botones.map((bt, i) => <G key={i}>
      <Rect x={bt.x - 13} y={bt.y - 7} width={26} height={14} rx={4} fill="#D0D5DB" stroke="#1F2E55" strokeWidth={1} />
      <SvgText x={bt.x} y={bt.y + 17} textAnchor="middle" fontFamily={FUENTE} fontSize={7} fill="#E8ECFF">{bt.etiqueta}</SvgText>
    </G>)}
    {f && <G>
      <Rect x={(m?.x ?? 26)} y={f.y} width={m?.ancho ?? 168} height={f.alto} rx={4} fill="#2C5AA0" />
      <SvgText x={plano.ancho / 2} y={f.y + 17} textAnchor="middle" fontFamily={FUENTE} fontWeight="700" fontSize={11} fill="#FFFFFF">{`${ficha.modelo} · MPPT`}</SvgText>
    </G>}
    {b && <Bornera plano={plano} />}
  </G>;
}

function Bornera({ plano }: { plano: PlanoVista }) {
  const b = plano.bornera!;
  return <G>
    <Rect x={6} y={b.y} width={plano.ancho - 12} height={b.alto} rx={8} fill="#2A2E35" />
    {plano.grupos.map(g => <SvgText key={g.etiqueta} x={g.x} y={g.y} textAnchor="middle" fontFamily={FUENTE} fontSize={9} fontWeight="700" fill="#EEEEEE">{g.etiqueta}</SvgText>)}
    {b.division && <Rect x={14} y={b.division} width={plano.ancho - 28} height={1} fill="#444A52" />}
    {plano.puertos.map(p => <G key={p.id}>
      <FormaPuerto p={p} />
      {p.polaridad && <SvgText x={p.ancla.x} y={p.y + p.alto + 10} textAnchor="middle" fontFamily={MONO} fontWeight="700" fontSize={10}
        fill={p.polaridad === '+' ? '#FF6B5E' : '#9AB8E0'}>{p.polaridad === '+' ? '+' : '−'}</SvgText>}
      <SvgText x={p.ancla.x} y={p.y + p.alto + (p.polaridad ? 19 : 11)} textAnchor="middle" fontFamily={FUENTE} fontSize={7.5} fontWeight="700"
        fill={p.polaridad ? '#FF4444' : '#C8CDD4'}>{p.etiqueta}</SvgText>
    </G>)}
  </G>;
}

/** Router: carcasa oscura con fila frontal de jack, RJ45 y SFP. */
function Router({ ficha, plano }: { ficha: FichaModelo; plano: PlanoVista }) {
  const { ancho, alto } = plano;
  const visibles = plano.puertos.filter((p, i, todos) => todos.findIndex(o => o.x === p.x) === i);
  return <G>
    <Defs>
      <LinearGradient id="vista-caja-oscura" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#5A5F66" /><Stop offset="1" stopColor="#3F4349" />
      </LinearGradient>
    </Defs>
    <Rect x={0} y={0} width={ancho} height={alto} rx={8} fill="url(#vista-caja-oscura)" />
    <SvgText x={14} y={22} fontFamily={FUENTE} fontWeight="700" fontSize={12} fill="#F1F3F5">{ficha.marca ?? ''}</SvgText>
    {plano.leds.map(l => <SvgText key={l.id} x={l.x} y={l.y + 14} textAnchor="middle" fontFamily={FUENTE} fontSize={6.5} fill="#D7DBE0">{l.nombre}</SvgText>)}
    {visibles.map(p => <G key={p.id}>
      <FormaPuerto p={p} />
      <SvgText x={p.x + p.ancho / 2} y={p.y + p.alto + 11} textAnchor="middle" fontFamily={FUENTE} fontSize={7.5}
        fill={p.poe === 'out' ? '#FFB15C' : '#D7DBE0'}>{p.etiqueta}</SvgText>
      {p.poe && <SvgText x={p.x + p.ancho / 2} y={p.y - 4} textAnchor="middle" fontFamily={FUENTE} fontSize={6.5} fontWeight="700"
        fill={p.poe === 'out' ? '#FFB15C' : '#9FD0FF'}>{p.poe === 'out' ? 'PoE out' : 'PoE in'}</SvgText>}
    </G>)}
    {plano.botones.map((bt, i) => <G key={i}>
      <Circle cx={bt.x} cy={bt.y} r={2.5} fill="#111" stroke="#888" strokeWidth={0.8} />
      <SvgText x={bt.x - 5} y={bt.y + 2.5} textAnchor="end" fontFamily={FUENTE} fontSize={6.5} fill="#C9CED4">{bt.etiqueta}</SvgText>
    </G>)}
  </G>;
}

export default function CuerpoEquipo(props: { ficha: FichaModelo; plano: PlanoVista; pantalla?: string }) {
  return props.plano.plantilla === 'router' ? <Router {...props} /> : <Mppt {...props} />;
}

