import React from 'react';
import { Circle, Ellipse, G, Line, Path, Rect, Text as TextoSvg } from 'react-native-svg';
import type { FichaModelo, PlanoVista } from '@compuzells/core';
import FormaPuerto from './FormaPuerto';

const T = {
  tinta: '#243140', claro: '#F8FAFC', metal: '#B9C1C9', azul: '#4D65A6', oscuro: '#343A40',
  solar: '#111A24', naranja: '#E8892B', rojo: '#D84B43', verde: '#398656', fuente: 'Arial',
};
const SvgText = (props: React.ComponentProps<typeof TextoSvg>) => <TextoSvg fontFamily={T.fuente} {...props} />;
type Props = { ficha: FichaModelo; plano: PlanoVista; pantalla?: string };
const titulo = (s: string, n = 18) => s.length > n ? `${s.slice(0, n - 1)}…` : s;

function Puertos({ plano }: { plano: PlanoVista }) {
  const visibles = plano.puertos.filter((p, i, todos) => todos.findIndex(o => o.x === p.x && o.y === p.y) === i);
  return <G>{visibles.map(p => <G key={p.id}>
    <FormaPuerto p={p} />
    <SvgText x={p.x + p.ancho / 2} y={p.cara === 'arriba' ? p.y - 4 : p.y + p.alto + 11}
      textAnchor="middle" fontSize={p.cara === 'frente' || p.cara === 'abajo' ? 7 : 6.5} fontWeight="700"
      fill={p.poe === 'out' ? T.naranja : p.polaridad === '+' ? T.rojo : T.tinta}>{p.cara === 'arriba' && p.polaridad ? p.polaridad : p.etiqueta}</SvgText>
    {p.poe && <SvgText x={p.x + p.ancho / 2} y={p.y - 4} textAnchor="middle" fontSize={6} fontWeight="700"
      fill={p.poe === 'out' ? T.naranja : T.azul}>{p.poe === 'out' ? 'PoE out' : 'PoE in'}</SvgText>}
  </G>)}</G>;
}

function Botones({ plano, redondo = false }: { plano: PlanoVista; redondo?: boolean }) {
  return <G>{plano.botones.map((b, i) => <G key={`${b.etiqueta}-${i}`}>
    {redondo ? <Circle cx={b.x} cy={b.y} r={7} fill="#E2E7EF" stroke="#8492A6" strokeWidth={1.5} />
      : <Rect x={b.x - 8} y={b.y - 6} width={16} height={12} rx={2} fill="#28323D" stroke="#8693A0" />}
    <SvgText x={b.x} y={b.y + 18} textAnchor="middle" fontSize={6.5} fontWeight="700" fill={redondo ? T.claro : T.tinta}>{b.etiqueta}</SvgText>
  </G>)}</G>;
}

function Mppt({ ficha, plano, pantalla }: Props) {
  const xtra = plano.leds.length > 2;
  const c = plano.carcasa, m = plano.modulo!, lcd = plano.pantalla;
  return <G>
    <Rect x={6} y={27} width={15} height={plano.alto - 54} rx={7} fill="#272A30" />
    <Rect x={plano.ancho - 21} y={27} width={15} height={plano.alto - 54} rx={7} fill="#272A30" />
    <Rect x={c.x} y={c.y} width={c.ancho} height={c.alto} rx={22} fill={plano.colorCarcasa} stroke="#C7CCD3" strokeWidth={3} />
    <SvgText x={plano.ancho / 2} y={47} textAnchor="middle" fontStyle="italic" fontWeight="800" fontSize={14} fill={xtra ? T.oscuro : T.claro}>{ficha.marca ?? 'MPPT'}</SvgText>
    <Rect x={m.x} y={m.y} width={m.ancho} height={m.alto} rx={xtra ? 7 : 16} fill={xtra ? '#4B5F9E' : '#DBDEE4'} />
    {lcd && <G>
      <Rect x={lcd.x - 3} y={lcd.y - 3} width={lcd.ancho + 6} height={lcd.alto + 6} rx={4} fill="#33486A" />
      <Rect x={lcd.x} y={lcd.y} width={lcd.ancho} height={lcd.alto} rx={2} fill="#B5CCD5" />
      <SvgText x={lcd.x + lcd.ancho / 2} y={lcd.y + lcd.alto / 2 + 7} textAnchor="middle" fontFamily="monospace" fontWeight="700" fontSize={20} fill="#152E45">{pantalla ?? '—'}</SvgText>
    </G>}
    {xtra && plano.leds.map(l => <SvgText key={l.id} x={l.x + 11} y={l.y + 3} fontSize={7} fontWeight="700" fill="#F7FAFF">{l.nombre}</SvgText>)}
    <Botones plano={plano} redondo />
    <Rect x={38} y={228} width={plano.ancho - 76} height={39} rx={3} fill={xtra ? T.azul : '#4D4E53'} />
    <SvgText x={plano.ancho / 2} y={254} textAnchor="middle" fontSize={18} fontWeight="900" fontStyle="italic" fill={T.claro}>MPPT</SvgText>
    <Rect x={26} y={plano.alto - 72} width={plano.ancho - 52} height={64} rx={5} fill="#D1D6DD" stroke="#AAB2BE" />
    <Rect x={30} y={plano.alto - 66} width={plano.ancho - 60} height={48} rx={4} fill="#3E434B" />
    {plano.grupos.map(g => <SvgText key={g.etiqueta} x={g.x} y={g.y} textAnchor="middle" fontSize={8} fontWeight="700" fill={T.claro}>{g.etiqueta}</SvgText>)}
    <Puertos plano={plano} />
  </G>;
}

function Router({ ficha, plano }: Props) {
  const c = plano.carcasa, claro = plano.silueta === 'antenas';
  return <G>
    {claro && <G>
      <Rect x={54} y={3} width={13} height={90} rx={6} fill="#E9ECEF" stroke="#B7BDC5" />
      <Rect x={plano.ancho - 67} y={3} width={13} height={90} rx={6} fill="#E9ECEF" stroke="#B7BDC5" />
    </G>}
    <Rect x={c.x} y={claro ? 65 : c.y + 16} width={c.ancho} height={claro ? 150 : c.alto - 30}
      rx={claro ? 30 : plano.silueta === 'rack' ? 4 : 8} fill={plano.colorCarcasa} stroke={claro ? '#D6DCE2' : '#2B3036'} strokeWidth={2} />
    {!claro && <Rect x={c.x + 8} y={88} width={c.ancho - 16} height={46} rx={3} fill="#A6ABB1" />}
    <SvgText x={plano.ancho / 2} y={claro ? 106 : 68} textAnchor="middle" fontSize={claro ? 16 : 13} fontWeight="800"
      fill={claro ? '#7D8996' : T.claro}>{ficha.marca ?? 'Router'}</SvgText>
    {!claro && plano.silueta === 'rack' && <G>{Array.from({ length: 18 }, (_, i) => <Line key={i} x1={32 + i * 25} y1={44} x2={40 + i * 25} y2={44} stroke="#24282D" strokeWidth={3} />)}</G>}
    <Puertos plano={plano} />
    <Botones plano={plano} />
  </G>;
}

function Bateria({ ficha, plano }: Props) {
  const c = plano.carcasa, litio = ficha.quimica === 'LiFePO4';
  return <G>
    <Rect x={c.x} y={46} width={c.ancho} height={c.alto - 32} rx={8} fill={plano.colorCarcasa} stroke="#9DA6B0" strokeWidth={2} />
    <Rect x={c.x} y={39} width={c.ancho} height={33} rx={6} fill={litio ? '#A8393F' : '#2C438F'} />
    {plano.silueta === 'manijas' ? <G>
      <Path d={`M ${c.x + 23} 42 V 20 H ${c.x + 47} V 42`} fill="none" stroke="#2C438F" strokeWidth={7} />
      <Path d={`M ${c.x + c.ancho - 47} 42 V 20 H ${c.x + c.ancho - 23} V 42`} fill="none" stroke="#2C438F" strokeWidth={7} />
    </G> : <Path d={`M ${c.x + 32} 39 Q ${plano.ancho / 2} 3 ${c.x + c.ancho - 32} 39`} fill="none" stroke={litio ? '#D5B7B6' : '#343943'} strokeWidth={8} />}
    <Rect x={c.x + 15} y={88} width={c.ancho - 30} height={72} rx={4} fill="#FBFCFD" />
    {litio && <Path d={`M ${c.x + c.ancho - 76} 160 L ${c.x + c.ancho - 16} 88 H ${c.x + c.ancho - 16} V 160 Z`} fill="#E26742" opacity={0.85} />}
    <SvgText x={c.x + 27} y={113} fontWeight="800" fontSize={18} fill={T.tinta}>{ficha.marca ?? ''}</SvgText>
    <SvgText x={c.x + 27} y={136} fontWeight="800" fontSize={14} fill={litio ? '#C4473B' : '#253E87'}>{titulo(ficha.modelo, 20)}</SvgText>
    <SvgText x={c.x + 27} y={151} fontSize={9} fill={T.tinta}>{litio ? 'LiFePO4 12.8 V · 100 Ah' : `AGM · ${ficha.modelo.includes('120') ? '120' : '100'} Ah`}</SvgText>
    <Puertos plano={plano} />
  </G>;
}

function PanelSolar({ ficha, plano }: Props) {
  const c = plano.carcasa;
  return <G>
    <Rect x={c.x} y={c.y} width={c.ancho} height={c.alto} fill="#CAD1D6" stroke="#75818B" strokeWidth={3} />
    <Rect x={c.x + 7} y={c.y + 7} width={c.ancho - 14} height={c.alto - 14} fill={T.solar} />
    {Array.from({ length: 6 }, (_, i) => <Line key={`v${i}`} x1={c.x + 7 + i * (c.ancho - 14) / 6} y1={c.y + 7} x2={c.x + 7 + i * (c.ancho - 14) / 6} y2={c.y + c.alto - 7} stroke="#6E7780" strokeWidth={0.7} />)}
    {Array.from({ length: 13 }, (_, i) => <Line key={`h${i}`} x1={c.x + 7} y1={c.y + 7 + i * (c.alto - 14) / 13} x2={c.x + c.ancho - 7} y2={c.y + 7 + i * (c.alto - 14) / 13} stroke="#66707A" strokeWidth={0.7} />)}
    <Rect x={28} y={plano.alto - 60} width={plano.ancho - 56} height={28} rx={4} fill="#232A31" />
    <Puertos plano={plano} />
    <SvgText x={plano.ancho / 2} y={plano.alto - 9} textAnchor="middle" fontSize={9} fill={T.tinta}>{titulo(ficha.modelo, 28)}</SvgText>
  </G>;
}

function Radio({ ficha, plano }: Props) {
  const c = plano.carcasa, plato = plano.silueta === 'plato', rejilla = plano.silueta === 'rejilla';
  return <G>
    {plato ? <G>
      <Ellipse cx={plano.ancho / 2} cy={plano.alto / 2 - 3} rx={c.ancho / 2} ry={c.alto / 2 - 4} fill="#F3F4F4" stroke="#C3CBD0" strokeWidth={3} />
      <Ellipse cx={plano.ancho / 2} cy={plano.alto / 2 - 3} rx={38} ry={38} fill="#E4E8EA" stroke="#C8CDD2" />
      <Rect x={plano.ancho / 2 - 18} y={plano.alto / 2 - 10} width={36} height={78} rx={8} fill="#F9FAFB" stroke="#C8CDD2" />
    </G> : <G>
      <Rect x={c.x + (rejilla ? 4 : 45)} y={c.y} width={c.ancho - (rejilla ? 8 : 90)} height={c.alto - 16}
        rx={rejilla ? 36 : 15} fill={plano.colorCarcasa} stroke="#CAD2D9" strokeWidth={2} />
      {rejilla ? Array.from({ length: 11 }, (_, i) => <Line key={i} x1={c.x + 20} y1={c.y + 20 + i * 18} x2={c.x + c.ancho - 20} y2={c.y + 20 + i * 18} stroke="#D4D9DD" strokeDasharray="2 5" />)
        : <Circle cx={plano.ancho / 2} cy={plano.alto / 2 - 30} r={17} fill="#E4E9ED" stroke="#D4DDE2" />}
    </G>}
    <SvgText x={plano.ancho / 2} y={plato ? 72 : 66} textAnchor="middle" fontSize={11} fontWeight="800" fill="#87949F">{ficha.marca ?? ''}</SvgText>
    <Puertos plano={plano} />
    <Botones plano={plano} />
  </G>;
}

function Inversor({ ficha, plano }: Props) {
  const c = plano.carcasa;
  return <G>
    <Rect x={c.x} y={c.y + 14} width={c.ancho} height={c.alto - 28} rx={13} fill={plano.colorCarcasa} stroke="#68747E" strokeWidth={3} />
    {Array.from({ length: 7 }, (_, i) => <Line key={i} x1={c.x + 28 + i * 32} y1={c.y + 21} x2={c.x + 28 + i * 32} y2={c.y + c.alto - 21} stroke="#99A8B0" strokeWidth={1} opacity={0.5} />)}
    <Rect x={c.x + 26} y={73} width={c.ancho - 52} height={58} rx={3} fill={ficha.marca === 'EPEVER' ? '#3E95CC' : '#C3DEE3'} />
    <SvgText x={plano.ancho / 2} y={98} textAnchor="middle" fontSize={16} fontWeight="900" fill={T.claro}>{titulo(ficha.modelo, 20)}</SvgText>
    <SvgText x={plano.ancho / 2} y={115} textAnchor="middle" fontSize={8} fontWeight="700" fill={T.claro}>PURE SINE WAVE INVERTER</SvgText>
    <Puertos plano={plano} />
    <Botones plano={plano} />
  </G>;
}

function Cargador({ ficha, plano }: Props) {
  const c = plano.carcasa;
  return <G>
    <Rect x={c.x} y={c.y + 12} width={c.ancho} height={c.alto - 24} rx={13} fill={plano.colorCarcasa} stroke="#272B30" strokeWidth={3} />
    {Array.from({ length: 9 }, (_, i) => <Line key={i} x1={c.x + 24} y1={c.y + 25 + i * 10} x2={c.x + c.ancho - 24} y2={c.y + 25 + i * 10} stroke="#1F2227" strokeWidth={3} />)}
    <Rect x={c.x + 46} y={68} width={c.ancho - 92} height={55} rx={6} fill="#454B50" />
    <SvgText x={plano.ancho / 2} y={94} textAnchor="middle" fontSize={14} fontWeight="900" fill={T.claro}>{ficha.marca ?? 'CHARGER'}</SvgText>
    <SvgText x={plano.ancho / 2} y={111} textAnchor="middle" fontSize={10} fill={T.claro}>{titulo(ficha.modelo)}</SvgText>
    <Puertos plano={plano} />
    <Botones plano={plano} />
  </G>;
}

function Inyector({ plano }: Props) {
  return <G>
    <Path d={`M 57 ${plano.alto / 2} C 110 44 156 87 212 ${plano.alto / 2}`} fill="none" stroke="#D8DEE3" strokeWidth={15} />
    <Path d={`M 57 ${plano.alto / 2} C 110 44 156 87 212 ${plano.alto / 2}`} fill="none" stroke="#F4F5F5" strokeWidth={12} />
    <Rect x={28} y={plano.alto / 2 - 25} width={45} height={50} rx={11} fill="#F8F9F9" stroke="#C9CDD2" />
    <Rect x={211} y={plano.alto / 2 - 18} width={31} height={36} rx={6} fill="#F8F9F9" stroke="#C9CDD2" />
    <Puertos plano={plano} />
  </G>;
}

export default function CuerpoEquipo(props: Props) {
  switch (props.plano.plantilla) {
    case 'controlador-mppt': return <Mppt {...props} />;
    case 'router': return <Router {...props} />;
    case 'bateria': return <Bateria {...props} />;
    case 'panel-fv': return <PanelSolar {...props} />;
    case 'radio-cpe': case 'radio-base': return <Radio {...props} />;
    case 'inversor': return <Inversor {...props} />;
    case 'cargador': return <Cargador {...props} />;
    case 'inyector-poe': return <Inyector {...props} />;
    default: return <G />;
  }
}
