import type { ImageSourcePropType } from "react-native";

/** Web: la foto se pide al sitio con su ruta tal cual. La app nativa usa fuenteImagen.native.ts. */
export function fuenteImagen(uri: string): ImageSourcePropType {
  return { uri };
}
