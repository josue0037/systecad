import React, { useRef } from "react";
import { View, Text, StyleSheet, TouchableOpacity, LayoutChangeEvent } from "react-native";
import Draggable from "./Draggable";
import { useDoubleTap } from "../utils/useDoubleTap";
import { TopologyIcon } from "./TopologyIcon";
import RotuloFijo from "./RotuloFijo";
import { ZOOM_CERCA } from "../utils/nivelDetalle";

interface Props {
  icon: string;
  title: string;
  subtitle?: string;
  accentColor: string;
  /** Si trae x,y y onMove, la caja es arrastrable (vive suelta en el lienzo).
   * Si se omiten, la caja fluye dentro del layout de su padre (está anidada). */
  x?: number;
  y?: number;
  onMove?: (x: number, y: number) => void;
  onDragMove?: (x: number, y: number) => void;
  onDrop?: (x: number, y: number) => void;
  onEdit?: () => void;
  /** tap sencillo en el encabezado (p. ej. abrir el menú de acciones del
   *  objeto: sacar al lienzo / editar). Solo si se provee. */
  onHeaderSingleTap?: () => void;
  /** comienza un arrastre real de la caja (p. ej. para cerrar el menú) */
  onDragStart?: () => void;
  onAdd?: () => void; // botón "+" para agregar un hijo directamente aquí
  /** botón "Abrir": ver solo lo que hay dentro de la caja */
  onAbrir?: () => void;
  addLabel?: string;
  children?: React.ReactNode;
  emptyLabel?: string;
  /** la caja se ilumina como zona de destino de un arrastre */
  highlighted?: boolean;
  highlightHint?: string;
  onMeasure?: (width: number, height: number) => void;
  onDragCancel?: () => void;
  /** solo para ver: la caja no se arrastra */
  bloqueado?: boolean;
  /** Zoom del lienzo: al alejar, el nombre de la caja se muestra en tamaño fijo encima. */
  zoom?: number;
}

function Content({ icon, title, subtitle, accentColor, onHeaderPress, onAdd, onAbrir, addLabel, children, emptyLabel, highlighted, highlightHint, onMeasure, zoom = 1 }: Omit<Props, "x" | "y" | "onMove" | "onDragMove" | "onDrop" | "onHeaderSingleTap" | "onEdit" | "onDragStart" | "onDragCancel"> & { onHeaderPress?: (x: number, y: number) => void }) {
  const hasChildren = !!children && React.Children.count(children) > 0;

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    onMeasure?.(width, height);
  };

  return (
    <View
      style={[
        styles.box,
        { borderColor: accentColor },
        highlighted && styles.boxHighlighted,
      ]}
      onLayout={handleLayout}
    >
      {highlighted && (
        <View style={[styles.dropBanner, { backgroundColor: accentColor }]}>
          <Text style={styles.dropBannerText}>{highlightHint ?? "Suelta aquí para colocar dentro"}</Text>
        </View>
      )}
      <View style={styles.header}>
        <TouchableOpacity
          style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
          onPress={(e) => onHeaderPress?.(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        >
          <TopologyIcon name={icon} size={20} color={accentColor} />
          <View style={{ marginLeft: 6, flexShrink: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {!!subtitle && (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
        </TouchableOpacity>
        {onAbrir && (
          <TouchableOpacity style={[styles.addBtn, styles.abrirBtn, { borderColor: accentColor }]} onPress={onAbrir}
            accessibilityRole="button" accessibilityLabel={`Abrir ${title}`} testID={`abrir-${title}`}>
            <Text style={[styles.addBtnText, { color: accentColor }]}>Abrir</Text>
          </TouchableOpacity>
        )}
        {onAdd && (
          <TouchableOpacity style={[styles.addBtn, { backgroundColor: accentColor }]} onPress={onAdd}>
            <Text style={styles.addBtnText}>+ {addLabel}</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.childrenWrap}>
        {hasChildren ? children : <Text style={styles.empty}>{emptyLabel}</Text>}
      </View>
      {zoom < ZOOM_CERCA ? <RotuloFijo texto={title} zoom={zoom} color={accentColor} testID={`rotulo-caja-${title}`} /> : null}
    </View>
  );
}

/** Caja visual que representa un Edificio o Contenedor y agrupa dentro de
 *  sí a sus hijos (contenedores/dispositivos), cumpliendo la jerarquía real:
 *  edificio → contenedores + dispositivos; contenedor → dispositivos.
 *
 *  La edición se abre con doble tap (en el encabezado o sobre el cuerpo);
 *  el botón "+" agrega un hijo directo con un solo tap. */
export default function GroupBox(props: Props) {
  const [triggerHeaderTap, cancelHeaderTap] = useDoubleTap({
    onSingleTap: props.onHeaderSingleTap,
    onDoubleTap: () => props.onEdit?.(),
  });

  // Ventana de "cierre de un arrastre": si el usuario suelta el ratón/táctil
  // justo sobre el encabezado al terminar de arrastrar la caja, el touchable
  // puede disparar un `onPress` nuevo que se interpretaría como un tap y
  // abriría la burbuja de opciones por accidente. Ignoramos taps del
  // encabezado durante un momento tras el arrastre.
  const dragGuardUntil = useRef(0);
  const armDragGuard = (ms: number) => () => {
    dragGuardUntil.current = Date.now() + ms;
  };

  if (props.x !== undefined && props.y !== undefined && props.onMove) {
    return (
      <Draggable
        x={props.x}
        y={props.y}
        onMove={props.onMove}
        onDoubleTap={props.onEdit}
        onDragMove={props.onDragMove}
        onDrop={(x, y) => {
          dragGuardUntil.current = Date.now() + 500;
          props.onDrop?.(x, y);
        }}
        onDragCancel={() => {
          dragGuardUntil.current = Date.now() + 500;
          props.onDragCancel?.();
        }}
        onDragStart={() => {
          // el gesto resultó un arrastre: cancelamos el tap pendiente del
          // encabezado (no abrir el menú de opciones) y avisamos hacia arriba
          dragGuardUntil.current = Date.now() + 1200;
          cancelHeaderTap();
          props.onDragStart?.();
        }}
        zIndex={1}
        captureTap={false}
        bloqueado={props.bloqueado}
      >
        <Content
          {...props}
          onHeaderPress={(x, y) => {
            if (Date.now() < dragGuardUntil.current) return;
            triggerHeaderTap(x, y);
          }}
        />
      </Draggable>
    );
  }
  return <Content {...props} onHeaderPress={triggerHeaderTap} />;
}

const styles = StyleSheet.create({
  box: {
    // translúcido: los cables se dibujan debajo de edificios y contenedores y deben verse a través
    backgroundColor: "rgba(249,250,251,0.45)",
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: "dashed",
    padding: 8,
    minWidth: 160,
    maxWidth: 420,
    margin: 4,
    userSelect: "none",
  } as any,
  boxHighlighted: {
    borderStyle: "solid",
    borderWidth: 3,
    backgroundColor: "rgba(239,246,255,0.6)",
    shadowColor: "#2563EB",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  dropBanner: { borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8, marginBottom: 6, alignSelf: "flex-start" },
  dropBannerText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  icon: { fontSize: 20 },
  title: { fontSize: 13, fontWeight: "800", color: "#111827" },
  subtitle: { fontSize: 10, color: "#6B7280" },
  addBtn: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, marginLeft: 6 },
  addBtnText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  abrirBtn: { backgroundColor: "#fff", borderWidth: 1 },
  childrenWrap: { flexDirection: "row", flexWrap: "wrap", minHeight: 8 },
  empty: { fontSize: 11, color: "#9CA3AF", fontStyle: "italic", padding: 6 },
});
