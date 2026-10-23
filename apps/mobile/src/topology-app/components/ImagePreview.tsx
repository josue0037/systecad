import React, { useState } from "react";
import { Image, ImageStyle, Modal, StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react-native";

interface Props {
  uri: string;
  accessibilityLabel: string;
  imageStyle: StyleProp<ImageStyle>;
  resizeMode?: "cover" | "contain" | "stretch" | "center";
  buttonStyle?: StyleProp<ViewStyle>;
  compact?: boolean;
}

/** Muestra una foto y permite abrirla en grande con controles de zoom. */
export default function ImagePreview({ uri, accessibilityLabel, imageStyle, resizeMode = "contain", buttonStyle, compact = false }: Props) {
  const [visible, setVisible] = useState(false);
  const [scale, setScale] = useState(1);

  const close = () => {
    setVisible(false);
    setScale(1);
  };

  return (
    <View style={styles.root}>
      <Image accessibilityLabel={accessibilityLabel} source={{ uri }} style={imageStyle} resizeMode={resizeMode} />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Ver imagen"
        style={[styles.openButton, compact && styles.compactButton, buttonStyle]}
        onPress={(event) => {
          event.stopPropagation();
          setScale(1);
          setVisible(true);
        }}
      >
        <Text style={styles.openText}>Ver imagen</Text>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View style={styles.viewer}>
            <View style={styles.header}>
              <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{accessibilityLabel}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cerrar imagen" onPress={close} style={styles.control}>
                <X size={22} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.imageArea}>
              <Image
                accessibilityLabel={accessibilityLabel}
                source={{ uri }}
                resizeMode="contain"
                style={[styles.largeImage, { transform: [{ scale }] }]}
              />
            </View>
            <View style={styles.controls}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Alejar imagen" disabled={scale <= 1} onPress={() => setScale((value) => Math.max(1, Number((value - 0.5).toFixed(1))))} style={[styles.control, scale <= 1 && styles.disabled]}>
                <ZoomOut size={21} color="#fff" />
              </TouchableOpacity>
              <Text accessibilityLiveRegion="polite" style={styles.zoomValue}>{Math.round(scale * 100)}%</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Acercar imagen" disabled={scale >= 4} onPress={() => setScale((value) => Math.min(4, Number((value + 0.5).toFixed(1))))} style={[styles.control, scale >= 4 && styles.disabled]}>
                <ZoomIn size={21} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Restablecer zoom" disabled={scale === 1} onPress={() => setScale(1)} style={[styles.control, scale === 1 && styles.disabled]}>
                <RotateCcw size={19} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center" },
  openButton: { minHeight: 34, justifyContent: "center", paddingHorizontal: 10, marginTop: 4, borderRadius: 7, backgroundColor: "#EFF6FF" },
  compactButton: { minHeight: 28, paddingHorizontal: 6, marginTop: 2 },
  openText: { color: "#1D4ED8", fontSize: 12, fontWeight: "700" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.94)", justifyContent: "center", padding: 12 },
  viewer: { flex: 1, maxHeight: "100%" },
  header: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flex: 1, color: "#fff", fontSize: 15, fontWeight: "600" },
  imageArea: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  largeImage: { width: "100%", height: "100%" },
  controls: { minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 },
  control: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#374151" },
  disabled: { opacity: 0.4 },
  zoomValue: { minWidth: 48, color: "#fff", textAlign: "center", fontVariant: ["tabular-nums"] },
});
