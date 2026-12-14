import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Photo } from "../types";
import { genId } from "../utils/id";
import { comprimirSiNecesario } from "../utils/image";
import ImagePreview from "./ImagePreview";
import { esBeta } from "../../beta/modo";
import { subirFotoTopologia } from "../../beta/fotos-api";
interface Props {
  label?: string;
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  multiple?: boolean;
  /** Si es false, no se permite eliminar fotos desde este componente */
  allowDeletion?: boolean;
  /**
   * En la beta, las fotos del lienzo se suben al almacenamiento del lienzo de
   * Práctica y quedan como /api/topologia/foto?id=…. Los reportes y las
   * propuestas mandan la foto completa con su envío: ahí va false.
   */
  subirAlLienzo?: boolean;
}

export default function PhotoPicker({ label = "Fotos", photos, onChange, multiple = true, allowDeletion = true, subirAlLienzo = true }: Props) {
  const [error, setError] = useState<string | undefined>(undefined);
  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: multiple,
      base64: true,
      quality: 0.6,
    });
    if (result.canceled) return;
    const newPhotos: Photo[] = [];
    for (const a of result.assets) {
      const mime = a.mimeType ?? "image/jpeg";
      if (!a.base64 || !["image/jpeg", "image/png", "image/webp"].includes(mime)) { setError("Selecciona fotos JPG, PNG o WebP."); continue; }
      const data = await comprimirSiNecesario(`data:${mime};base64,${a.base64}`);
      const uri = esBeta && subirAlLienzo ? await subirFotoTopologia(data).then(f => f.uri).catch(e => {
        setError(e instanceof Error ? e.message : "No se pudo guardar la foto compartida.");
        return "";
      }) : data;
      if (!uri) continue;
      if (uri.length > 750000) { setError("Alguna foto supera 550 KB; usa imágenes más pequeñas."); continue; }
      newPhotos.push({ id: genId("ph"), uri });
    }
    if (newPhotos.length > 0) setError(undefined);
    onChange(multiple ? [...photos, ...newPhotos] : newPhotos);
  };

  const remove = (id: string) => {
    if (!allowDeletion) {
      Alert.alert(
        "Acceso restringido",
        "Solo puedes eliminar imágenes desde el formulario de carga original del objeto."
      );
      return;
    }
    onChange(photos.filter((p) => p.id !== id));
  };

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {photos.map((p) => (
          <View key={p.id} style={styles.thumbWrap}>
            <ImagePreview accessibilityLabel="Foto" uri={p.uri} imageStyle={styles.thumb} compact galeria={photos.map((f) => f.uri)} onLongPress={() => remove(p.id)} />
          </View>        ))}
        <TouchableOpacity accessibilityLabel="Agregar foto" style={styles.addBtn} onPress={pick}>
          <Text style={{ fontSize: 24, color: "#6B7280" }}>+</Text>
        </TouchableOpacity>
      </ScrollView>
      {esBeta ? <Text style={styles.hint}>Se comparte con los técnicos autorizados del lienzo.</Text> : null}
      {photos.length > 0 && (
        <Text style={styles.hint}>
          {allowDeletion
            ? "Mantén presionada una foto para eliminarla"
            : "Solo el administrador puede eliminar estas fotos"}
        </Text>
      )}
      {!!error && <Text style={styles.errorHint}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 6 },
  thumbWrap: { marginRight: 8 },
  thumb: { width: 72, height: 72, borderRadius: 8, backgroundColor: "#eee" },
  addBtn: {
    width: 72,
    height: 72,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  hint: { fontSize: 11, color: "#9CA3AF", marginTop: 4 },
  errorHint: { fontSize: 12, color: "#DC2626", marginTop: 4 },
});

