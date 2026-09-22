import React from "react";
import { View, Text, TouchableOpacity, Image, StyleSheet, ScrollView } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Photo } from "../types";
import { genId } from "../utils/id";

interface Props {
  label?: string;
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  multiple?: boolean;
}

export default function PhotoPicker({ label = "Fotos", photos, onChange, multiple = true }: Props) {
  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: multiple,
      quality: 0.6,
    });
    if (result.canceled) return;
    const newPhotos: Photo[] = result.assets.map((a) => ({ id: genId("ph"), uri: a.uri }));
    onChange(multiple ? [...photos, ...newPhotos] : newPhotos);
  };

  const remove = (id: string) => onChange(photos.filter((p) => p.id !== id));

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {photos.map((p) => (
          <TouchableOpacity key={p.id} onLongPress={() => remove(p.id)} style={styles.thumbWrap}>
            <Image source={{ uri: p.uri }} style={styles.thumb} />
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.addBtn} onPress={pick}>
          <Text style={{ fontSize: 24, color: "#6B7280" }}>+</Text>
        </TouchableOpacity>
      </ScrollView>
      {photos.length > 0 && <Text style={styles.hint}>Mantén presionada una foto para eliminarla</Text>}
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
});

