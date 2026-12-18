import React, { useEffect } from 'react';
import { Animated, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg from 'react-native-svg';
import { estadoLed, type FichaModelo, type PlanoVista } from '@compuzells/core';
import { useDoubleTap } from '../../utils/useDoubleTap';
import { useParpadeo } from '../../utils/useParpadeo';
import CuerpoEquipo from './CuerpoEquipo';
import type { DeviceStatus, Marca } from '../../types';
import { clavePuerto } from '../../utils/estados';

type Puerto = FichaModelo['puertos'][number];
export type EstadoEquipo = { leds: Record<string, string>; pantalla?: string; alarmas: { nivel: 'AVISO' | 'BLOQUEO'; mensaje: string }[];
  /** Puertos de datos con cable de un switch o router encendido: llevan su LED de enlace prendido. */
  enlaces?: string[] };

interface Props {
  ficha: FichaModelo;
  plano: PlanoVista;
  estado?: EstadoEquipo;
  selected?: boolean;
  onPress?: () => void;
  onDoublePress?: () => void;
  onPortPress?: (puerto: Puerto) => void;
  /** pulsación larga sobre un puerto: ver sus datos */
  onPortLongPress?: (puerto: Puerto) => void;
  onPortLayout?: (id: string, punto: { x: number; y: number }) => void;
  /** Al alejar no hay áreas de toque por puerto: el toque cae en el cuerpo y selecciona el equipo. */
  simplificada?: boolean;
  /** Puertos marcados en campo y estado del equipo: se dibujan encima. */
  marcas?: Record<string, Marca>;
  status?: DeviceStatus;
}

/** Cómo se ve un equipo que no está operativo (operativo se ve como siempre). */
export const ESTADO_EQUIPO: Partial<Record<DeviceStatus, { color: string; fondo: string; texto: string }>> = {
  falla: { color: '#DC2626', fondo: '#FEE2E2', texto: 'Falla' },
  mantenimiento: { color: '#D97706', fondo: '#FEF3C7', texto: 'Mantenimiento' },
  retirado: { color: '#9CA3AF', fondo: '#F3F4F6', texto: 'Retirado' },
};

/** Encima del puerto marcado: rojo con ✕ si no funciona, gris rayado si está deshabilitado. */
export function MarcaPuerto({ x, y, ancho, alto, estado }: { x: number; y: number; ancho: number; alto: number; estado: Marca['estado'] }) {
  const lado = Math.max(ancho, alto) + 6;
  const izq = x + ancho / 2 - lado / 2, arriba = y + alto / 2 - lado / 2;
  if (estado === 'no-funciona') return <View pointerEvents="none" testID="marca-no-funciona"
    style={[styles.marca, { left: izq, top: arriba, width: lado, height: lado, borderColor: '#DC2626', backgroundColor: 'rgba(220,38,38,0.3)' }]}>
    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: lado * 0.62, lineHeight: lado * 0.8, textShadowColor: '#7F1D1D', textShadowRadius: 2 }}>✕</Text>
  </View>;
  return <View pointerEvents="none" testID="marca-deshabilitado" style={[styles.marca, { left: izq, top: arriba, width: lado, height: lado, borderColor: '#6B7280',
    borderStyle: 'dashed', backgroundColor: 'rgba(156,163,175,0.75)',
    backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.55) 0 3px, transparent 3px 7px)' } as object]} />;
}

const BORDE = 2;
const ENCABEZADO = 26;
const LED = 10;
const ENLACE = 6;

function LedVista({ x, y, valor, nombre }: { x: number; y: number; valor: string; nombre: string }) {
  const { color, parpadeo } = estadoLed(valor);
  const { opacity, reducir } = useParpadeo(parpadeo);
  return <Animated.View accessibilityLabel={`${nombre}: ${valor}`} style={[styles.led,
    { left: x - LED / 2, top: y - LED / 2, backgroundColor: color, opacity, shadowColor: color },
    reducir && parpadeo !== 'no' && { borderColor: '#FFF', borderWidth: 2 }]} />;
}

/** Equipo dibujado de frente como el real, con sus bornes y puertos en su
 *  posición física. Los puertos son tocables y anclan los cables. */
export default function VistaEquipo({ ficha, plano, estado, selected, onPress, onDoublePress, onPortPress, onPortLongPress, onPortLayout, simplificada, marcas, status }: Props) {
  const [tocar] = useDoubleTap({ onSingleTap: () => onPress?.(), onDoubleTap: () => onDoublePress?.() });
  const origenY = BORDE + ENCABEZADO;
  useEffect(() => {
    plano.puertos.forEach(p => onPortLayout?.(p.id, { x: BORDE + p.ancla.x, y: origenY + p.ancla.y }));
    // onPortLayout cambia en cada render del lienzo; basta con reemitir al cambiar el plano.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plano]);
  const porId = new Map(ficha.puertos.map(p => [p.id, p]));
  const alarma = estado?.alarmas?.[0];
  const est = status ? ESTADO_EQUIPO[status] : undefined;
  // un jack se dibuja una vez aunque el plano traiga sus dos polos
  const dibujadas = new Set<string>();
  const marcadas = marcas ? plano.puertos.flatMap(p => {
    const clave = clavePuerto(ficha, p.id), m = marcas[clave];
    if (!m || dibujadas.has(clave)) return [];
    dibujadas.add(clave);
    return [{ p, m }];
  }) : [];
  return <View style={[styles.marco, { width: plano.ancho + 2 * BORDE }, est && { borderColor: est.color, backgroundColor: est.fondo },
    status === 'retirado' && { opacity: 0.55 }, selected && styles.selected]} testID={`ficha-${ficha.id}`}>
    {est ? <View style={[styles.etiquetaEstado, { backgroundColor: est.color }]} testID={`estado-${status}`}><Text style={styles.etiquetaEstadoTexto}>{est.texto}</Text></View> : null}
    <TouchableOpacity style={styles.encabezado} onPress={e => tocar(e.nativeEvent.pageX, e.nativeEvent.pageY)}>
      <Text style={styles.sigla}>{ficha.sigla}</Text>
      <Text style={styles.nombre} numberOfLines={1}>{`${ficha.marca ?? ''} ${ficha.modelo}`.trim()}</Text>
    </TouchableOpacity>
    <View style={{ width: plano.ancho, height: plano.alto }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={e => tocar(e.nativeEvent.pageX, e.nativeEvent.pageY)}>
        <Svg width={plano.ancho} height={plano.alto}>
          <CuerpoEquipo ficha={ficha} plano={plano} pantalla={estado?.pantalla} />
        </Svg>
      </Pressable>
      {marcadas.map(({ p, m }) => <MarcaPuerto key={`m-${p.id}`} x={p.x} y={p.y} ancho={p.ancho} alto={p.alto} estado={m.estado} />)}
      {estado?.enlaces?.length ? plano.puertos.filter(p => estado.enlaces!.includes(p.id) && !marcas?.[clavePuerto(ficha, p.id)] && status !== 'retirado' && status !== 'falla').map(p =>
        <View key={`enlace-${p.id}`} pointerEvents="none" testID={`enlace-${p.id}`} accessibilityLabel={`Enlace activo en ${p.id}`}
          style={[styles.enlace, { left: p.x + p.ancho - ENLACE - 1, top: p.y + 1 }]} />) : null}
      {plano.leds.map(l => <LedVista key={l.id} x={l.x} y={l.y} nombre={l.nombre} valor={estado?.leds[l.id] ?? 'apagado'} />)}
      {simplificada ? null : plano.puertos.map(p => {
        const puerto = porId.get(p.id);
        return puerto && <Pressable key={p.id} hitSlop={4} accessibilityRole="button"
          accessibilityLabel={`Puerto ${puerto.nombre}, ${puerto.id}`}
          style={[styles.toque,
            { left: p.x + (p.forma === 'jack' && p.polaridad === '-' ? p.ancho / 2 : 0), top: p.y,
              width: p.forma === 'jack' && p.polaridad ? p.ancho / 2 : p.ancho, height: p.alto }]}
          onPress={() => onPortPress?.(puerto)}
          onLongPress={() => onPortLongPress?.(puerto)} />;
      })}
    </View>
    {alarma && <View style={[styles.alarma, { backgroundColor: alarma.nivel === 'BLOQUEO' ? '#FEE2E2' : '#FEF3C7' }]}>
      <Text style={styles.alarmaTexto}>{alarma.mensaje}{(estado?.alarmas.length ?? 0) > 1 ? ` +${estado!.alarmas.length - 1}` : ''}</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  marco: { borderWidth: BORDE, borderColor: 'transparent', borderRadius: 12 },
  selected: { borderColor: '#2563EB' },
  encabezado: { height: ENCABEZADO, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 },
  sigla: { backgroundColor: '#1A3A6E', color: '#FFF', fontWeight: '900', fontSize: 10, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  nombre: { flex: 1, color: '#1E293B', fontSize: 11, fontWeight: '800' },
  led: { position: 'absolute', width: LED, height: LED, borderRadius: LED / 2, borderColor: '#1F2937', borderWidth: 1, shadowOpacity: 0.9, shadowRadius: 4 },
  toque: { position: 'absolute', borderRadius: 3 },
  enlace: { position: 'absolute', width: ENLACE, height: ENLACE, borderRadius: 1, backgroundColor: '#22C55E', borderWidth: 0.5, borderColor: '#14532D',
    shadowColor: '#22C55E', shadowOpacity: 0.9, shadowRadius: 3 },
  marca: { position: 'absolute', borderWidth: 2, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  etiquetaEstado: { position: 'absolute', top: -11, right: 8, zIndex: 2, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  etiquetaEstadoTexto: { color: '#FFF', fontWeight: '900', fontSize: 10 },
  alarma: { padding: 6, borderRadius: 6, marginTop: 4 },
  alarmaTexto: { color: '#7F1D1D', fontSize: 9, fontWeight: '700' },
});
