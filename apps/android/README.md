# APK de Systecad

App de Android que abre la beta (`https://systecad.pages.dev`) en Chrome a pantalla completa
(Trusted Web Activity). Todo lo que se ve es la beta publicada: cada versión nueva de la beta
llega sola al teléfono, sin reinstalar. El APK solo cambia si cambian el ícono, el nombre o el dominio.

El sitio está en `sitio` dentro de `app/build.gradle` (o en la variable `APK_SITIO` al compilar).
Ese dominio debe resolver y servir `/.well-known/assetlinks.json` sin sesión.

## Cómo se compila
El flujo `.github/workflows/apk.yml` lo compila en GitHub:
- En cada PR que toca `apps/android/`: compila con una llave de prueba (solo para comprobar).
- En `main` o con **Actions → APK → Run workflow**: firma con la llave del repositorio y publica
  el APK en **Releases**.

## Llave de firma (una sola vez)
Android solo instala una versión encima de otra si las dos llevan la misma llave. Guárdala bien:
si se pierde, hay que desinstalar la app en cada teléfono e instalar de nuevo.

En **Settings → Secrets and variables → Actions** del repositorio:
- `APK_KEYSTORE_BASE64`: el archivo `.jks` en base64.
- `APK_KEYSTORE_PASSWORD`: su contraseña (la misma para la llave, alias `systecad`).

La huella SHA-256 de esa llave está en `apps/mobile/public/.well-known/assetlinks.json`; con ella
Android confirma que la app es del sitio y oculta la barra de direcciones. Si cambias de llave,
cambia también la huella ahí.

## Requisitos en el teléfono
Android 8 o más nuevo y Chrome instalado (el inicio con Google y Turnstile no funcionan dentro de
un WebView simple; por eso la app usa Chrome).
