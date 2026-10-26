import React, { useState } from "react";
import { Image, ImageStyle, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Maximize2 } from "lucide-react-native";
import VisorFoto from "./VisorFoto";

interface Props {
  uri: string;
  accessibilityLabel: string;
  imageStyle: StyleProp<ImageStyle>;
  resizeMode?: "cover" | "contain" | "stretch" | "center";
  /** Miniatura chica: la marca de ampliar se hace más pequeña. */
  compact?: boolean;
  /** Todas las fotos del grupo, para pasar de una a otra en el visor; `uri` es la que se abre. */
  galeria?: string[];
  onLongPress?: () => void;
  /** Contenedor de la miniatura; por omisión se ajusta a la foto. Con una foto de ancho 100 %, pasa `alignSelf: "stretch"`. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Foto que se abre en el visor al tocarla, con zoom y arrastre. */
export default function ImagePreview({ uri, accessibilityLabel, imageStyle, resizeMode = "contain", compact = false, galeria, onLongPress, style, testID }: Props) {
  const [visible, setVisible] = useState(false);
  const fotos = galeria?.includes(uri) ? galeria : [uri];
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Ampliar ${accessibilityLabel.toLowerCase()}`} accessibilityHint="Abre la foto con zoom"
      onPress={() => setVisible(true)} onLongPress={onLongPress} testID={testID ?? "foto-ampliar"}
      style={({ hovered, focused }: any) => [styles.raiz, (hovered || focused) && styles.resaltada, cursorZoom, style]}>
      <Image accessibilityIgnoresInvertColors source={{ uri }} style={imageStyle} resizeMode={resizeMode} />
      <View style={[styles.marca, compact && styles.marcaChica]} pointerEvents="none">
        <Maximize2 size={compact ? 10 : 13} color="#fff" />
      </View>
    </Pressable>
    <VisorFoto visible={visible} fotos={fotos} inicio={fotos.indexOf(uri)} titulo={accessibilityLabel} onCerrar={() => setVisible(false)} />
  </>;
}

const cursorZoom = { cursor: "zoom-in" } as object;

const styles = StyleSheet.create({
  raiz: { position: "relative", alignSelf: "flex-start", borderRadius: 8 },
  resaltada: { opacity: 0.88 },
  marca: { position: "absolute", right: 4, bottom: 4, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(17,24,39,0.6)" },
  marcaChica: { right: 2, bottom: 2, width: 16, height: 16, borderRadius: 8 },
});
