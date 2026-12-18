import { fuenteImagen } from "../../plataforma/fuenteImagen";
import React from "react";
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native";
import { useDoubleTap } from "../utils/useDoubleTap";
import { TopologyIcon } from "./TopologyIcon";

interface Props {
  icon: string;
  photo?: string;
  title: string;
  subtitle?: string;
  color: string;
  selected?: boolean;
  /** tap sencillo (p. ej. elegir origen/destino al conectar) */
  onPress?: () => void;
  /** doble tap → abre la edición del dispositivo */
  onDoublePress?: () => void;
  onLongPress?: () => void;
  width?: number;
  /** alto fijo: al alejar el zoom la tarjeta ocupa lo mismo que el equipo dibujado */
  height?: number;
  /** false: tarjeta puramente visual, sin responder propio (se usa dentro de
   *  un <Draggable>, que ya maneja tap/doble tap/arrastre). Por defecto true. */
  interactive?: boolean;
}

/** Tarjeta visual de un dispositivo. Es puramente presentacional: se usa
 *  tanto dentro de un <Draggable> (dispositivo suelto en el lienzo) como
 *  dentro de un <GroupBox> (dispositivo anidado dentro de un contenedor o
 *  edificio), donde no necesita posición propia porque fluye en el layout
 *  del padre. La edición se abre con doble tap para evitar aperturas
 *  accidentales; en el dispositivo suelto (interactive=false) son el
 *  <Draggable> y el <CanvasNode> quienes gestionan los gestos. */
export default function NodeCard({ photo, icon, title, subtitle, color, selected, onPress, onDoublePress, onLongPress, width = 108, height, interactive = true }: Props) {
  const [triggerTap] = useDoubleTap({
    onSingleTap: onPress,
    onDoubleTap: () => onDoublePress?.(),
  });

  const card = (
    <>
      {/* en el lienzo la foto no lleva visor: tocar el equipo lo selecciona; se amplía desde Detalles */}
      {!!photo && <Image accessibilityLabel={`Foto de ${title}`} source={fuenteImagen(photo)} style={{ width: 72, height: 44, marginBottom: 4 }} resizeMode="contain" />}
      <TopologyIcon name={icon} size={20} color={color} />
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {!!subtitle && (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      )}
    </>
  );

  if (!interactive) {
    return <View style={[styles.node, { width, borderColor: color }, height ? { height, justifyContent: "center" } : null, selected && styles.selected]}>{card}</View>;
  }

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={(e) => triggerTap(e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onLongPress={onLongPress}
      style={[styles.node, { width, borderColor: color }, height ? { height, justifyContent: "center" } : null, selected && styles.selected]}
    >
      {card}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  node: {
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 2,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    margin: 4,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
    userSelect: "none",
  } as any,
  selected: { borderWidth: 3, borderColor: "#2563EB" },
  icon: { fontSize: 20 },
  title: { fontSize: 11, fontWeight: "700", color: "#111827", marginTop: 2, textAlign: "center" },
  subtitle: { fontSize: 9, color: "#6B7280", textAlign: "center" },
});
