import React from 'react';
import { Text, View } from 'react-native';
import { colors, estadoColor, radius, spacing } from '../theme';
import { Badge, Btn } from './ui';
import { etiqueta } from '../lib/labels';
import type { Enlace } from '../api/resources';

/**
 * Etiqueta legible de un dispositivo de un leg del enlace: instancia
 * concreta (marca + modelo + serie) o el texto legacy equipoEmisor/Receptor.
 */
export function nombreDispositivoEnlace(
  inst: Enlace['instanciaEmisora'],
  legacy: string | null,
): string {
  if (inst) {
    const modelo = [inst.modelo?.marca, inst.modelo?.nombre]
      .filter(Boolean)
      .join(' ');
    return `${modelo || 'Equipo'} · ${inst.numeroSerie ?? 'sin serie'}`;
  }
  return legacy ?? '—';
}

/**
 * Overlay de un enlace RF (RF-13/HU-02 de la especificación): muestra el flujo
 * por sentido a nivel de dispositivo — qué nodo/torre emite, con qué
 * dispositivo emisor, hacia qué dispositivo receptor y qué nodo recibe:
 * "Nodo B recibe a través del dispositivo Z la señal del dispositivo X
 * proveniente del Nodo A". Se abre al hacer clic en la línea del mapa.
 */
export function EnlaceOverlay({
  enlace,
  onCerrar,
  onEliminar,
}: {
  enlace: Enlace;
  onCerrar: () => void;
  onEliminar: (id: string) => void;
}) {
  const emisor = nombreDispositivoEnlace(enlace.instanciaEmisora, enlace.equipoEmisor);
  const receptor = nombreDispositivoEnlace(enlace.instanciaReceptora, enlace.equipoReceptor);
  const origen = enlace.nodoOrigen?.nombreNodo ?? '—';
  const destino = enlace.nodoDestino?.nombreNodo ?? '—';

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'fixed',
        top: 14,
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: 4000,
      } as any}
    >
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.lg,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          shadowColor: '#0F172A',
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          maxWidth: 640,
          alignItems: 'center',
        } as any}
      >
        {/* Torre emisora ➜ torre receptora, con estado por leg */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={styles.nodo}>
            {origen}
          </Text>
          <Badge valor={enlace.estadoLegTx} color={estadoColor[enlace.estadoLegTx]} />
          <Text style={{ fontSize: 16, color: colors.textMuted }}>➜</Text>
          <Badge valor={enlace.estadoLegRx} color={estadoColor[enlace.estadoLegRx]} />
          <Text numberOfLines={1} style={styles.nodo}>
            {destino}
          </Text>
        </View>

        {/* Dispositivo emisor ➜ dispositivo receptor */}
        <View style={{ marginTop: 8, alignItems: 'center', gap: 2 }}>
          <Text numberOfLines={2} style={styles.dispositivo}>
            Emite: {emisor}
          </Text>
          <Text numberOfLines={2} style={styles.dispositivo}>
            Recibe: {receptor}
          </Text>
        </View>

        <Text style={styles.detalle}>
          {etiqueta(enlace.tipoMedio)}
          {enlace.frecuenciaGhz != null ? ` · ${enlace.frecuenciaGhz} GHz` : ''}
          {enlace.distanciaKm != null ? ` · ${enlace.distanciaKm} km` : ''}
          {` · Estado: ${etiqueta(enlace.estadoEnlace)}`}
        </Text>

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
          <Btn label="✕ Cerrar" variant="ghost" onPress={onCerrar} style={{ paddingHorizontal: 10 }} />
          <Btn
            label="Eliminar enlace"
            variant="danger"
            onPress={() => onEliminar(enlace.id)}
            style={{ paddingHorizontal: 10 }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = {
  nodo: { fontSize: 13, fontWeight: '700', color: colors.text },
  dispositivo: { fontSize: 12, fontWeight: '600', color: colors.text, textAlign: 'center' },
  detalle: { fontSize: 11, color: colors.textMuted, marginTop: 6, textAlign: 'center' },
} as const;
