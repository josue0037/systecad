# App nativa (Expo) — plan por fases

Objetivo: una app de Android (APK) hecha con Expo que abra el lienzo de Systecad
sin depender del navegador y que reciba actualizaciones sin reinstalar (EAS Update).
Reemplaza al APK de Chrome (`apps/android`, Trusted Web Activity).

## Fase 0 — Base (este cambio)
- `app.json`: nombre **Systecad**, slug `systecad`, paquete `com.yskrow.systecad`
  (el mismo del APK de Chrome), `versionCode` 100, `runtimeVersion` por versión de la app.
- `app.config.ts`: variantes `development` (`.dev`) y `preview` (`.prueba`) con paquete
  aparte, para probar sin pisar la app buena. Lee `EAS_PROJECT_ID` y, si existe, activa
  EAS Update (`https://u.expo.dev/<id>`).
- `eas.json`: perfiles `development`, `preview` y `production`, todos APK, cada uno con su
  canal de actualizaciones y `EXPO_PUBLIC_MODO=beta` (la app nativa arranca el lienzo).
  `production` firma con la llave local del APK de Chrome (`credentials.json`, fuera del repo),
  así la app nativa se instala encima sin desinstalar.
- Persistencia local en el teléfono (antes todo quedaba en memoria y se perdía al cerrar):
  - `src/plataforma/instalar.native.ts` instala `localStorage` sobre SQLite
    (`expo-sqlite/localStorage/install`): sesión, tutorial visto, novedades, lienzo de Práctica.
  - `src/plataforma/kv.native.ts`: almacén clave → texto en SQLite para **Mis nodos**,
    las **copias sin internet** y la **cola de envíos** (en web siguen en IndexedDB).
  - En web no cambia nada: Metro elige los archivos `.native.ts` solo en Android/iOS.

## Fase 1 — Cuenta de Expo y primer APK
El proyecto se crea en la cuenta dueña del token (`yaelsrc`). Todo se hace desde GitHub con `.github/workflows/app-nativa.yml`:
1. En expo.dev → *Account settings → Access tokens* crear un token y guardarlo en el repo como
   secreto `EXPO_TOKEN`.
2. *Actions → App nativa → Run workflow* con perfil `preview`. La primera vez crea el proyecto en
   expo.dev y muestra su id en el resumen; ese id va en `extra.eas.projectId` de `app.json`.
3. El APK se compila en EAS y se firma con la llave del APK de Chrome (secretos
   `APK_KEYSTORE_BASE64` / `APK_KEYSTORE_PASSWORD`). El enlace de descarga sale en el resumen.
4. Cada cambio de la app que llega a `main` se publica como actualización (EAS Update) para los
   APK instalados.

## Fase 2 — Servidor
La app nativa usa las mismas funciones de Pages que la web (`/api/...`), ahora con
URL absoluta y la sesión en un encabezado:
- `src/beta/red.ts`: todas las llamadas pasan por `pedirBeta`. En web va al mismo dominio
  con la cookie; en nativo a `EXPO_PUBLIC_BETA_URL` (por omisión `https://systecad.pages.dev`, porque `systecad.yskrow.com` no tiene DNS público)
  con `Authorization: Bearer <sesión>`.
- Entrar: `src/beta/EntrarApp.tsx` con `@react-native-google-signin/google-signin`
  (librería nativa: pide APK nuevo). El ID token se pide para el cliente web de la beta
  y se cambia en `POST /api/sesion-app` por una sesión firmada de 30 días, que la app
  guarda en su `localStorage` (SQLite). Los términos se aceptan en la misma pantalla.
- En Pages, la puerta y `quien()` aceptan esa sesión en `Bearer` además de la cookie;
  con `Bearer` no se pide `Origin` (la app no lo manda y otro sitio no puede poner el encabezado).
- Turnstile solo está en el feedback web; en nativo queda pendiente.
- Google Cloud: un cliente OAuth de Android por paquete con la huella SHA-1 de la llave
  del APK (ver `docs/beta/configuracion.md`, paso 4.5).

## Fase 3 — Reemplazar lo que solo existe en web
| Hoy (web) | En nativo |
|---|---|
| Mapa `maplibre-gl` (`NodoMapa.tsx`) | `@maplibre/maplibre-react-native` o `react-native-maps` |
| Importar/exportar archivo (`<input type=file>`, descarga) | Hecho: `src/plataforma/archivo.native.ts` con el selector de `expo-file-system` (ya va en el APK) |
| Zoom con rueda/gestos del navegador | `react-native-gesture-handler` (pellizco) |
| `navigator.onLine` y eventos online/offline | `expo-network` |
| Botón atrás con `history` (`atras.ts`) | `BackHandler` de Android |
| `window.confirm` (`lib/confirm.ts`) | `Alert.alert` |
| Service worker para abrir sin internet | No hace falta: el código va dentro del APK |

## Fase 4 — Publicar
Íconos y pantalla de inicio propios, pruebas en teléfono, build `production` firmada con la
llave del APK de Chrome y publicación en Releases. Desde ahí, los cambios de JS llegan por
EAS Update; solo un cambio nativo (nueva librería nativa, permisos) pide APK nuevo.
