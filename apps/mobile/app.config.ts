// Configuración dinámica encima de app.json.
//
// APP_VARIANT (lo pone eas.json en cada perfil):
// - "development" / "preview": paquete y nombre aparte, para tener la versión
//   de prueba instalada junto a la buena sin pisarla.
// - "production" (o sin valor): com.yskrow.systecad, el mismo paquete que el APK
//   de Chrome (apps/android). Firmada con la misma llave, la app nativa se
//   instala encima de ese APK sin desinstalar nada.
//
// EAS_PROJECT_ID: el id del proyecto en expo.dev. Sin él la app compila igual,
// pero no recibe actualizaciones (EAS Update). Se obtiene con `eas init` y se
// pega en extra.eas.projectId de app.json (o en esta variable).
import type { ConfigContext, ExpoConfig } from "expo/config";

const variante = process.env.APP_VARIANT ?? "production";
const sufijo = variante === "development" ? ".dev" : variante === "preview" ? ".prueba" : "";
const etiqueta = variante === "development" ? " (dev)" : variante === "preview" ? " (prueba)" : "";

export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID ?? (config.extra?.eas as { projectId?: string } | undefined)?.projectId;
  return {
    ...config,
    name: `${config.name ?? "Systecad"}${etiqueta}`,
    slug: config.slug ?? "systecad",
    android: { ...config.android, package: `com.yskrow.systecad${sufijo}` },
    ios: { ...config.ios, bundleIdentifier: `com.yskrow.systecad${sufijo}` },
    plugins: [...(config.plugins ?? []), "expo-updates"],
    extra: { ...config.extra, variante, ...(projectId ? { eas: { projectId } } : {}) },
    ...(projectId ? { updates: { ...config.updates, url: `https://u.expo.dev/${projectId}` } } : {}),
  } as ExpoConfig;
};
