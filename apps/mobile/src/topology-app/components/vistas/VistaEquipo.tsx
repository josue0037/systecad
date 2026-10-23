import React, { useEffect } from 'react';
import { Animated, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg from 'react-native-svg';
import { estadoLed, type FichaModelo, type PlanoVista } from '@compuzells/core';
import { useDoubleTap } from '../../utils/useDoubleTap';
import { useParpadeo } from '../../utils/useParpadeo';
import CuerpoEquipo from './CuerpoEquipo';

type Puerto = FichaModelo['puertos'][number];
export type EstadoEquipo = { leds: Record<string, string>; pantalla?: string; alarmas: { nivel: 'AVISO' | 'BLOQUEO'; mensaje: string }[] };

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
}

const BORDE = 2;
const ENCABEZADO = 26;
const LED = 10;

function LedVista({ x, y, valor, nombre }: { x: number; y: number; valor: string; nombre: string }) {
  const { color, parpadeo } = estadoLed(valor);
  const { opacity, reducir } = useParpadeo(parpadeo);
  return <Animated.View accessibilityLabel={`${nombre}: ${valor}`} style={[styles.led,
    { left: x - LED / 2, top: y - LED / 2, backgroundColor: color, opacity, shadowColor: color },
    reducir && parpadeo !== 'no' && { borderColor: '#FFF', borderWidth: 2 }]} />;
}

/** Equipo dibujado de frente como el real, con sus bornes y puertos en su
 *  posición física. Los puertos son tocables y anclan los cables. */
export default function VistaEquipo({ ficha, plano, estado, selected, onPress, onDoublePress, onPortPress, onPortLongPress, onPortLayout, simplificada }: Props) {
  const [tocar] = useDoubleTap({ onSingleTap: () => onPress?.(), onDoubleTap: () => onDoublePress?.() });
  const origenY = BORDE + ENCABEZADO;
  useEffect(() => {
    plano.puertos.forEach(p => onPortLayout?.(p.id, { x: BORDE + p.ancla.x, y: origenY + p.ancla.y }));
    // onPortLayout cambia en cada render del lienzo; basta con reemitir al cambiar el plano.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plano]);
  const porId = new Map(ficha.puertos.map(p => [p.id, p]));
  const alarma = estado?.alarmas?.[0];
  return <View style={[styles.marco, { width: plano.ancho + 2 * BORDE }, selected && styles.selected]} testID={`ficha-${ficha.id}`}>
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
  alarma: { padding: 6, borderRadius: 6, marginTop: 4 },
  alarmaTexto: { color: '#7F1D1D', fontSize: 9, fontWeight: '700' },
});
