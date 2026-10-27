import React, { useMemo, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { Cable } from 'lucide-react-native';
import { agruparPuertos, estadoLed, planoVista, type FichaModelo } from '@compuzells/core';
import { useDoubleTap } from '../utils/useDoubleTap';
import { useParpadeo } from '../utils/useParpadeo';
import VistaEquipo, { ESTADO_EQUIPO, type EstadoEquipo } from './vistas/VistaEquipo';
import type { DeviceStatus, Marca } from '../types';
import { clavePuerto, COLOR_ESTADO, TEXTO_ESTADO } from '../utils/estados';
import RotuloFijo from './RotuloFijo';
import { ZOOM_CERCA } from '../utils/nivelDetalle';

type Puerto = FichaModelo['puertos'][number];
type Estado = EstadoEquipo;
type Caja = { x: number; y: number; width: number; height: number };

interface Props {
  ficha: FichaModelo;
  estado?: Estado;
  selected?: boolean;
  onPress?: () => void;
  onDoublePress?: () => void;
  onPortPress?: (puerto: Puerto) => void;
  /** pulsación larga sobre un puerto: ver sus datos */
  onPortLongPress?: (puerto: Puerto) => void;
  onPortLayout?: (id: string, punto: { x: number; y: number }) => void;
  /** Zoom del lienzo: al alejar se agrega el rótulo de tamaño fijo. */
  zoom?: number;
  /** Al alejar los puertos no se tocan uno por uno: el toque selecciona el equipo. */
  simplificada?: boolean;
  rotulo?: { texto: string; detalle?: string };
  /** Puertos marcados en campo y estado del equipo. */
  marcas?: Record<string, Marca>;
  status?: DeviceStatus;
}

const encabezado = (rol: FichaModelo['rol']) =>
  ['radio', 'antena'].includes(rol) ? '#5B21B6'
    : ['router', 'switch', 'fibra', 'infraestructura'].includes(rol) ? '#075985' : '#1E3A5F';

function Luz({ nombre, valor }: { nombre: string; valor: string }) {
  const { color, parpadeo } = estadoLed(valor);
  const { opacity, reducir } = useParpadeo(parpadeo);
  return <View style={styles.ledItem} accessibilityLabel={`${nombre}: ${valor}`}>
    <Animated.View style={[styles.ledDot, { backgroundColor: color, opacity }, reducir && parpadeo !== 'no' && { borderColor: color, borderWidth: 2 }]} />
    <Text style={styles.ledName} numberOfLines={1}>{nombre}</Text>
  </View>;
}

export default function FichaDispositivo(props: Props) {
  const plano = useMemo(() => planoVista(props.ficha), [props.ficha]);
  const cuerpo = plano ? <VistaEquipo {...props} plano={plano} /> : <FichaGenerica {...props} />;
  const { zoom = 1, rotulo } = props;
  if (!rotulo || zoom >= ZOOM_CERCA) return cuerpo;
  return <View>
    {cuerpo}
    <RotuloFijo texto={rotulo.texto} detalle={rotulo.detalle} zoom={zoom} ancho={plano ? plano.ancho : 220} testID={`rotulo-${props.ficha.id}`} />
  </View>;
}

/** Tarjeta genérica para las familias que aún no tienen vista dibujada. */
function FichaGenerica({ ficha, estado, selected, onPress, onDoublePress, onPortPress, onPortLongPress, onPortLayout, simplificada, marcas, status }: Props) {
  const [tocarHeader] = useDoubleTap({ onSingleTap: () => onPress?.(), onDoubleTap: () => onDoublePress?.() });
  const zonas = agruparPuertos(ficha);
  const zonasLayout = useRef<Record<string, Caja>>({});
  const puertosLayout = useRef<Record<string, Caja>>({});
  const emitir = (zona: string, id: string) => {
    const z = zonasLayout.current[zona], p = puertosLayout.current[id];
    if (z && p) onPortLayout?.(id, { x: z.x + p.x + p.width / 2, y: z.y + p.y + p.height / 2 });
  };
  const alMedir = (e: LayoutChangeEvent): Caja => e.nativeEvent.layout;
  const renderZona = (zona: keyof typeof zonas, titulo: string) => zonas[zona].length ? (
    <View key={zona} style={styles.zona} pointerEvents={simplificada ? 'none' : 'auto'} onLayout={e => {
      zonasLayout.current[zona] = alMedir(e);
      zonas[zona].forEach(p => emitir(zona, p.id));
    }}>
      <Text style={styles.zonaTitulo}>{titulo}</Text>
      {zonas[zona].map(puerto => { const marca = marcas?.[clavePuerto(ficha, puerto.id)]; return <TouchableOpacity
        key={puerto.id}
        accessibilityLabel={`Puerto ${puerto.nombre}, ${puerto.id}${marca ? `, ${TEXTO_ESTADO[marca.estado]}` : ''}`}
        style={[styles.puerto, marca && { borderColor: COLOR_ESTADO[marca.estado], backgroundColor: marca.estado === 'no-funciona' ? '#FEE2E2' : '#F3F4F6' }]}
        onPress={() => onPortPress?.(puerto)}
          onLongPress={() => onPortLongPress?.(puerto)}
        onLayout={e => { puertosLayout.current[puerto.id] = alMedir(e); emitir(zona, puerto.id); }}
      >
        <Cable size={12} color="#64748B" />
        <Text style={styles.puertoNombre} numberOfLines={1}>{puerto.nombre}</Text>
        <Text style={styles.puertoId}>{puerto.id}</Text>
        {puerto.polaridad && <Text style={[styles.polaridad, { color: puerto.polaridad === '+' ? '#DC2626' : '#111827' }]}>{puerto.polaridad === '+' ? '+' : '−'}</Text>}
        <Text style={styles.familia}>{puerto.conector.familia}</Text>
        {marca ? <Text style={{ color: COLOR_ESTADO[marca.estado], fontSize: 10, fontWeight: '900' }}>{marca.estado === 'no-funciona' ? '✕' : '—'}</Text> : null}
      </TouchableOpacity>; })}
    </View>
  ) : null;
  const alarma = estado?.alarmas?.[0];
  const est = status ? ESTADO_EQUIPO[status] : undefined;
  return <View style={[styles.ficha, est && { borderColor: est.color }, status === 'retirado' && { opacity: 0.55 }, selected && styles.selected]} testID={`ficha-${ficha.id}`}>
    {est ? <Text style={{ backgroundColor: est.color, color: '#FFF', fontWeight: '900', fontSize: 10, textAlign: 'center', paddingVertical: 2 }}>{est.texto}</Text> : null}
    <TouchableOpacity style={[styles.header, { backgroundColor: encabezado(ficha.rol) }]} onPress={e => tocarHeader(e.nativeEvent.pageX, e.nativeEvent.pageY)}>
      <Text style={styles.sigla}>{ficha.sigla}</Text>
      <View style={{ flex: 1 }}><Text style={styles.marca} numberOfLines={1}>{ficha.marca ?? ficha.rol}</Text><Text style={styles.modelo} numberOfLines={1}>{ficha.modelo}</Text></View>
    </TouchableOpacity>
    {ficha.frente.pantalla && <View style={styles.lcdMarco}><View style={styles.lcd}><Text style={styles.lcdTexto}>{estado?.pantalla ?? '—'}</Text></View></View>}
    {!!ficha.frente.leds.length && <View style={styles.leds}>{ficha.frente.leds.map(led => <Luz key={led.id} nombre={led.nombre} valor={estado?.leds[led.id] ?? 'apagado'} />)}</View>}
    {!!ficha.frente.botones.length && <View style={styles.botones}>{ficha.frente.botones.map((boton, i) => <Text key={`${boton}-${i}`} style={styles.boton}>{boton}</Text>)}</View>}
    {renderZona('energia', 'ENERGÍA')}{renderZona('red', 'RED')}{renderZona('rf', 'RF')}
    {alarma && <View style={[styles.alarma, { backgroundColor: alarma.nivel === 'BLOQUEO' ? '#FEE2E2' : '#FEF3C7' }]}><Text style={styles.alarmaTexto}>{alarma.mensaje}{(estado?.alarmas.length ?? 0) > 1 ? ` +${estado!.alarmas.length - 1}` : ''}</Text></View>}
  </View>;
}

const styles = StyleSheet.create({
  ficha: { width: 220, margin: 4, borderRadius: 12, borderWidth: 2, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC', overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, elevation: 4 },
  selected: { borderColor: '#2563EB', borderWidth: 3 },
  header: { padding: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
  sigla: { backgroundColor: '#FFF', color: '#1E3A5F', fontWeight: '900', fontSize: 12, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 5 },
  marca: { color: '#DBEAFE', fontSize: 10, fontWeight: '600' },
  modelo: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  lcdMarco: { backgroundColor: '#1E3A5F', margin: 10, marginBottom: 6, padding: 4, borderRadius: 7 },
  lcd: { backgroundColor: '#A8C4D8', height: 48, borderRadius: 4, justifyContent: 'center', alignItems: 'center' },
  lcdTexto: { fontSize: 18, color: '#0A1A2A', fontWeight: '800' },
  leds: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 7 },
  ledItem: { alignItems: 'center', maxWidth: 56 },
  ledDot: { width: 12, height: 12, borderRadius: 6, borderColor: '#475569', borderWidth: 1 },
  ledName: { color: '#475569', fontSize: 9, fontWeight: '700', marginTop: 3 },
  botones: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingBottom: 7 },
  boton: { borderRadius: 4, backgroundColor: '#CBD5E1', color: '#334155', paddingHorizontal: 6, paddingVertical: 3, fontSize: 8 },
  zona: { paddingHorizontal: 8, paddingBottom: 7 },
  zonaTitulo: { color: '#64748B', fontSize: 9, fontWeight: '800', marginBottom: 3 },
  puerto: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF', borderColor: '#CBD5E1', borderWidth: 1, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 4, marginBottom: 3 },
  puertoNombre: { flex: 1, color: '#1E293B', fontSize: 9, fontWeight: '700' },
  puertoId: { color: '#64748B', fontSize: 8 },
  polaridad: { fontSize: 12, fontWeight: '900' },
  familia: { color: '#94A3B8', fontSize: 7 },
  alarma: { padding: 7 }, alarmaTexto: { color: '#7F1D1D', fontSize: 9, fontWeight: '700' },
});
