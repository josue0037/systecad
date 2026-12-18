import type { ReactNode } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

/**
 * App nativa: Android dibuja la app detrás de la barra de estado y de la barra de
 * gestos. Este marco deja ese espacio libre para que el encabezado y la barra
 * inferior no queden debajo de ellas.
 */
export default function MarcoSeguro({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }} edges={["top", "bottom", "left", "right"]}>
        {children}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
