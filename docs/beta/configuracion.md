# Beta web: configuración (una sola vez)

La beta es un sitio estático en Cloudflare Pages. Una función que corre antes
de cada petición (`apps/mobile/functions/_middleware.ts`) solo deja pasar a
quien entró con Google y está en la lista de técnicos del servidor propio; los
demás solo ven la página de entrada. Todo lo que guarda la beta (técnicos,
feedback, validaciones, nodos compartidos y el lienzo común de Práctica con sus
fotos) vive en el servidor, al que solo llegan las funciones de
`apps/mobile/functions/api/`. Ningún secreto vive en el repo ni en el navegador.

```
Técnico ──"Iniciar sesión con Google"──▶ /api/sesion
                                          │ verifica el token de Google y que el correo
                                          │ esté en la lista de técnicos → cookie firmada (12 h o 30 días, HttpOnly)
                                          ▼
systecad.yskrow.com ── sitio (catálogo, lienzo, feedback) + /api/estado · /api/feedback · /api/validacion · /api/topologia · /api/nodos
                                          │ cookie + Turnstile en el feedback
                                          ▼
                       Servidor propio (Cloudflare Tunnel, clave compartida) ──▶ PostgreSQL
                       técnicos · feedback · validaciones · nodos · lienzo de Práctica y fotos
                                                                              ▲
GitHub Action "Validaciones de la beta" (diario) ─── lee validaciones ────────┘
        └─▶ PR que cambia packages/db/catalogo/estado-fichas.json ──▶ Josue lo integra
```

## 1. Servidor propio y lista de técnicos

Instala el servidor con [servidor-local.md](servidor-local.md) (Docker, túnel de
Cloudflare y `docker compose up`). La lista de acceso es la tabla `tecnico_beta`
y se maneja en el servidor con `deploy/servidor/tecnicos.sh`:

- Para aprobar a alguien: `./tecnicos.sh agregar correo@gmail.com "Nombre" validador`
  (sin `validador`, solo ve y comenta). Ese nombre es el que aparece en cada
  comentario, validación y versión: la beta no deja que el técnico lo escriba,
  así nadie puede firmar como otro. Un correo que no está no puede entrar.
- Para quitar el permiso de validar: `./tecnicos.sh validador correo no`; para
  quitar el acceso: `./tecnicos.sh quitar correo`. No hace falta publicar nada.
- La primera vez que un técnico entra con la casilla "Estoy de acuerdo"
  marcada, el servidor guarda la versión de los términos y la fecha
  (`./tecnicos.sh lista` la muestra). La página de entrada solo muestra la
  casilla si esa versión no es la vigente: quien ya aceptó entra directo. Si
  cambias los términos, sube `TERMINOS_VERSION` en `functions/_lib/terminos.ts`
  y `TERMINOS` en `public/entrar.js` (una prueba revisa que coincidan): a cada
  técnico se le vuelve a pedir la casilla una vez.

## 2. Turnstile (anti-bots)

Cloudflare → **Turnstile → Add widget**:
- Hostnames: `systecad.yskrow.com` y el dominio de vistas previas de Pages
  (`<proyecto>.pages.dev`).
- Modo: Managed.
- Copia el **Site Key** (público) y el **Secret Key** (secreto).

## 3. Cloudflare Pages

**Workers & Pages → Create → Pages → Connect to Git** y elige `josue0037/systecad`.

| Ajuste | Valor |
|---|---|
| Production branch | `main` |
| Root directory | `apps/mobile` |
| Build command | `pnpm --filter @compuzells/core build && pnpm --filter mobile web:build:beta` |
| Build output directory | `dist` |

Variables de **build** (Settings → Variables and Secrets, tipo texto):

| Variable | Valor |
|---|---|
| `NODE_VERSION` | `22` |
| `PNPM_VERSION` | `11.5.2` |
| `EXPO_PUBLIC_TURNSTILE_SITEKEY` | el Site Key de Turnstile |

Variables de las **funciones** (mismas pantallas; las marcadas como secreto, tipo *Secret*):

| Variable | Valor |
|---|---|
| `GOOGLE_CLIENT_ID` | el ID de cliente de Google del paso 4 (termina en `.apps.googleusercontent.com`) |
| `SESION_SECRETO` (secreto) | una clave larga al azar, distinta de la del servidor (mínimo 32 caracteres) |
| `SERVIDOR_URL` | `https://systecad-datos.yskrow.com` |
| `SERVIDOR_CLAVE` (secreto) | la `BETA_CLAVE` del `.env` del servidor |
| `TURNSTILE_SECRET` (secreto) | el Secret Key de Turnstile |

Si falta cualquiera de estas, las funciones responden "No se pudo completar" y
no guardan nada (fallan cerradas).

El lienzo común de Práctica es una única topología en el servidor con revisión
optimista. Cada guardado compara la revisión para detectar escrituras
simultáneas; la beta ofrece cargar la versión del equipo o publicar la local.
Las fotos de hasta 750 KB se guardan en la base del servidor y la topología solo
conserva `/api/topologia/foto?id=…`; se sirven solo a técnicos con sesión
aprobada.

**Custom domains → Set up a domain**: `systecad.yskrow.com`.

`public/_headers` ya trae la política de seguridad (CSP sin `unsafe-eval`, HSTS,
`nosniff`, sin iframes ajenos) y la caché larga de los archivos con hash.

Si después de unir un PR la app sigue en la versión anterior, revisa que exista un
despliegue de producción del commit de `main` en **Deployments**. Si GitHub no le
avisó a Pages del push, ahí mismo se reintenta o se crea un despliegue de `main`.

## 4. Login con Google

1. Entra a console.cloud.google.com con tu cuenta y crea un proyecto
   ("Systecad beta"). No pide tarjeta.
2. **APIs y servicios → Pantalla de consentimiento de OAuth** (o "Google Auth
   Platform → Branding"): tipo **Externo**, nombre "Systecad beta", tu correo
   de soporte y de contacto. En **Audiencia**, publica la app (**En
   producción**); con solo correo y nombre no requiere verificación de Google.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**:
   - Orígenes autorizados de JavaScript: `https://systecad.yskrow.com` y
     `https://systecad.pages.dev`.
   - No hace falta URI de redireccionamiento.
4. Copia el **ID de cliente** para `GOOGLE_CLIENT_ID`.

5. **App nativa (APK)**: en el mismo proyecto, **Credenciales → Crear credenciales →
   ID de cliente de OAuth → Android**, una vez por paquete:

   | Nombre | Nombre del paquete | Huella SHA-1 |
   |---|---|---|
   | Systecad app | `com.yskrow.systecad` | `FB:94:E5:84:B8:B7:8D:92:C1:C7:57:F4:B9:92:67:BF:00:60:DF:65` |
   | Systecad app (prueba) | `com.yskrow.systecad.prueba` | la misma |

   La huella es la de la llave del APK (`systecad-apk.jks`, alias `systecad`), con la
   que EAS firma todas las variantes. Estos clientes no se copian a ningún lado: la app
   pide el token con el ID del cliente web (lo lee de `/api/config`) y Google la reconoce
   por paquete y huella. Sin ellos, el botón "Entrar con Google" del APK muestra el
   código 10. Para ver la huella otra vez:
   `keytool -list -v -keystore systecad-apk.jks -alias systecad`.

**Quién entra**: solo los correos de la lista de técnicos (`tecnicos.sh`). Aprobar a
alguien es `tecnicos.sh agregar`; quitarlo, `tecnicos.sh quitar` (su sesión se cierra la
próxima vez que la app consulte su estado, lo que pasa cada vez que se abre).

Las vistas previas de cada PR (`<algo>.systecad.pages.dev`) no pueden usar el
login de Google porque Google no acepta comodines en los orígenes; se prueban
en `systecad.pages.dev` o en el dominio final.

## 5. Límite por IP

Cloudflare (dominio yskrow.com) → **Security → WAF → Rate limiting rules**:
- Si la ruta empieza con `/api/` y el método es `POST`
- 5 peticiones por minuto por IP → bloquear 10 minutos.

Además, el servidor limita 20 comentarios y 60 validaciones por día por correo.

## 6. GitHub: PR de validaciones

1. **Settings → Secrets and variables → Actions → New repository secret**:
   `SERVIDOR_URL` y `SERVIDOR_CLAVE` (los mismos de Pages).
2. **Settings → Actions → General → Workflow permissions**: activa
   "Allow GitHub Actions to create and approve pull requests".

La acción "Validaciones de la beta" corre cada día a las 8:00 (Ciudad de
México) y también a mano desde **Actions → Validaciones de la beta → Run
workflow**. Si hay validaciones nuevas, abre un PR con el cambio en
`estado-fichas.json` y el catálogo regenerado, y marca esas validaciones como
"en PR" en el servidor. Al integrarlo, la siguiente publicación muestra las fichas como
validadas o rechazadas. Si no estás de acuerdo con alguna, cierra el PR.

Los PR que abre una acción no disparan CI por sí solos; por eso la acción corre
las pruebas antes de abrirlo, y el CI completo corre al integrarlo en `main`.

## Si aparece "No se pudo completar (código …)"

| Código | Qué falló | Qué revisar |
|---|---|---|
| C1 | Falta una variable de las funciones | Settings → Variables and Secrets (Production) y Retry deployment |
| S1–S4 | Falla del servidor propio | Ver la tabla en [servidor-local.md](servidor-local.md) |
| X1 | Otro error (p. ej. no se pudieron bajar las llaves de Google) | Real-time logs de las funciones |

## Novedades y versión

La versión ya no se configura en Cloudflare: sale de la primera entrada de
`apps/mobile/src/beta/novedades.json`. El build le agrega el commit
(`CF_PAGES_COMMIT_SHA`, que Pages da solo) y escribe `dist/version.json`. Si
tenías `EXPO_PUBLIC_VERSION` en las variables, ya no se usa y se puede borrar.

Cada PR que cambie algo que vea el técnico agrega su versión al inicio de
`novedades.json`:

```json
{
  "version": "0.6.0",
  "fecha": "2026-10-28",
  "titulo": "Frase corta (hasta 80 caracteres)",
  "resumen": "Una o dos oraciones de lo más importante (hasta 300).",
  "detalle": [
    { "tipo": "nuevo", "texto": "Lo que aparece al tocar Ver más detalle." },
    { "tipo": "mejora", "texto": "..." },
    { "tipo": "correccion", "texto": "..." }
  ]
}
```

- La más nueva va primero; la prueba `functions-pruebas/novedades.test.ts` revisa el formato en CI.
- Si un cambio de código no es visible (pruebas, documentación), no hace falta nueva versión.
- Una ficha nueva se agrega también a `packages/db/catalogo/fichas-nuevas.json` con su fecha:
  así lleva la etiqueta Nuevo en el Catálogo y en Agregar dispositivo hasta que cada técnico la abre.
- Con la app abierta, cada técnico ve el aviso "Hay una versión nueva" en menos de
  10 minutos o al volver a la pestaña. Nunca se recarga sola.
- Si el cambio sube `FORMATO_SESION` (`src/beta/sesion.ts`), el aviso pide exportar
  la topología antes de recargar.

## Probar antes de abrirlo a los técnicos

En `systecad.pages.dev` o en el dominio final:
- Sin sesión, cualquier ruta lleva a la página de entrada y `/api/estado` responde 401.
- Un correo de Google que no está en la lista de técnicos ve "no tiene acceso a la beta".
- El botón de Google no responde hasta marcar "Estoy de acuerdo"; al entrar, `./tecnicos.sh lista` muestra la versión y la fecha.
- Mandar un comentario con `=HYPERLINK("http://x")` y `<script>`: en el servidor queda como texto y en la app se muestra como texto.
- Un técnico sin `validador` no ve los botones; si los fuerza desde el navegador, recibe "Tu correo no tiene permiso de validador".
- El nombre que guarda el servidor es el de la lista de técnicos, aunque el navegador mande otro.
- En dos sesiones aprobadas, los cambios y las fotos del lienzo aparecen en ambos dispositivos; al quitar una foto, deja de aparecer en la topología compartida.
- Con dos sesiones editando a la vez, el segundo guardado recibe conflicto y la interfaz permite cargar lo del equipo o publicar la versión local.
- Una foto no puede abrirse sin una sesión aprobada y no tiene enlace público.
- La consola del navegador no muestra errores de CSP (incluido el widget de Turnstile).
