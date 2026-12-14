# Beta web: configuración (una sola vez)

La beta es un sitio estático en Cloudflare Pages. Una función que corre antes
de cada petición (`apps/mobile/functions/_middleware.ts`) solo deja pasar a
quien entró con Google y está registrado en la pestaña Tecnicos de la hoja;
los demás solo ven la página de entrada. El feedback y las validaciones van a
la hoja a través de `apps/mobile/functions/api/`. Ningún secreto vive en el
repo ni en el navegador.

> Con servidor propio (`SERVIDOR_URL` y `SERVIDOR_CLAVE` en Pages), el feedback y las
> validaciones se guardan en el servidor en lugar de la hoja; la hoja sigue siendo
> la lista de Tecnicos. Ver [servidor-local.md](servidor-local.md).

```
Técnico ──"Iniciar sesión con Google"──▶ /api/sesion
                                          │ verifica el token de Google y que el correo
                                          │ esté en Tecnicos → cookie firmada (12 h o 30 días, HttpOnly)
                                          ▼
systecad.yskrow.com ── sitio (catálogo, lienzo, feedback) + /api/estado · /api/feedback · /api/validacion · /api/topologia
                                          │ cookie + Turnstile en el feedback
                                          ▼
                       Apps Script (clave compartida) ──▶ Hoja de Google (Feedback · Tecnicos · Validaciones · Topologia beta)
                                │ fotos privadas en Google Drive, servidas solo a técnicos autorizados
                                                                              ▲
GitHub Action "Validaciones de la beta" (diario) ─── lee validaciones ────────┘
        └─▶ PR que cambia packages/db/catalogo/estado-fichas.json ──▶ Josue lo integra
```

## 1. Hoja de Google y Apps Script

1. Crea una hoja de Google nueva, por ejemplo "Systecad beta".
2. **Extensiones → Apps Script**. Borra lo que trae y pega el contenido de
   `apps/mobile/hoja-beta/Codigo.gs`. Guarda.
3. **Configuración del proyecto (engrane) → Propiedades del script → Agregar**:
   - Propiedad: `CLAVE`
   - Valor: una clave larga al azar (mínimo 32 caracteres). Puedes generarla
     en una terminal con `openssl rand -hex 32`. Guárdala; la usarás en Pages y en GitHub.
4. **Implementar → Nueva implementación → Aplicación web**:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona** (el script rechaza todo lo que no traiga la clave)
   - Copia la URL que termina en `/exec`. Es `HOJA_URL`.
5. Las pestañas Feedback, Tecnicos y Validaciones se crean solas con el primer uso. `Topologia beta` se crea al abrir el lienzo compartido.
6. **Tecnicos** (la lista de acceso): para aprobar a alguien, regístralo aquí con su
   correo (columna A), su nombre (B) y "sí" en Validador (C) si puede validar
   fichas. Ese nombre es el que aparece en cada comentario y validación: la
   beta no deja que el técnico lo escriba, así nadie puede firmar como otro.
   Un correo que no está registrado no puede entrar. Para quitar el permiso
   de validar, borra el "sí"; para quitar el acceso, borra la fila. No hace
   falta publicar nada.
7. La columna D, **Aceptó términos**, la llena la beta: la primera vez que un
   técnico entra con la casilla "Estoy de acuerdo" marcada, guarda la versión
   de los términos y la fecha. No la edites a mano. La página de entrada solo
   muestra la casilla si la versión de esta columna no es la vigente: quien ya
   aceptó entra directo. Si cambias los términos, sube `TERMINOS_VERSION` en
   `functions/_lib/terminos.ts` y `TERMINOS` en `public/entrar.js` (una prueba
   revisa que coincidan): a cada técnico se le vuelve a pedir la casilla una vez
   y la columna se actualiza.

Cuando cambies `Codigo.gs`, vuelve a pegarlo y usa **Implementar → Gestionar
implementaciones → Editar → Nueva versión** para conservar la misma URL. Para
las fotos, selecciona `autorizarFotos` en el editor y pulsa **Ejecutar** una
vez; acepta el permiso de Google Drive con la misma cuenta que ejecuta la app.
Después publica una nueva versión. Las fotos quedan en una carpeta privada de
Drive, y Cloudflare las entrega solo después de validar la sesión del técnico.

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
| `SESION_SECRETO` (secreto) | una clave larga al azar, distinta de la de la hoja (mínimo 32 caracteres) |
| `HOJA_URL` | la URL `/exec` del Apps Script |
| `HOJA_CLAVE` (secreto) | la clave del paso 1.3 |
| `TURNSTILE_SECRET` (secreto) | el Secret Key de Turnstile |

Si falta cualquiera de estas, las funciones responden "No se pudo completar" y
no guardan nada (fallan cerradas). El lienzo compartido usa la hoja y la carpeta
privada de Drive que crea Apps Script; no requiere una variable nueva en Pages.

La hoja `Topologia beta` guarda una única topología común con revisión
optimista. Cada guardado compara la revisión para detectar escrituras
simultáneas; la beta ofrece cargar la versión del equipo o publicar la local.
El JSON se divide en celdas de menos de 40 000 caracteres. Las fotos de hasta
550 KB se guardan como archivos privados en Drive y la topología solo conserva
sus identificadores. No compartas los archivos de esa carpeta públicamente.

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

**Quién entra**: solo los correos registrados en la pestaña Tecnicos. Aprobar a
alguien es agregar su fila; quitarlo es borrarla (su sesión se cierra la
próxima vez que la app consulte su estado, lo que pasa cada vez que se abre).

Las vistas previas de cada PR (`<algo>.systecad.pages.dev`) no pueden usar el
login de Google porque Google no acepta comodines en los orígenes; se prueban
en `systecad.pages.dev` o en el dominio final.

## 5. Límite por IP

Cloudflare (dominio yskrow.com) → **Security → WAF → Rate limiting rules**:
- Si la ruta empieza con `/api/` y el método es `POST`
- 5 peticiones por minuto por IP → bloquear 10 minutos.

Además, la hoja limita 20 comentarios y 60 validaciones por día por correo.

## 6. GitHub: PR de validaciones

1. **Settings → Secrets and variables → Actions → New repository secret**:
   `HOJA_URL` y `HOJA_CLAVE` (los mismos de arriba).
2. **Settings → Actions → General → Workflow permissions**: activa
   "Allow GitHub Actions to create and approve pull requests".

La acción "Validaciones de la beta" corre cada día a las 8:00 (Ciudad de
México) y también a mano desde **Actions → Validaciones de la beta → Run
workflow**. Si hay validaciones nuevas, abre un PR con el cambio en
`estado-fichas.json` y el catálogo regenerado, y marca esas filas como "en PR"
en la hoja. Al integrarlo, la siguiente publicación muestra las fichas como
validadas o rechazadas. Si no estás de acuerdo con alguna, cierra el PR.

Los PR que abre una acción no disparan CI por sí solos; por eso la acción corre
las pruebas antes de abrirlo, y el CI completo corre al integrarlo en `main`.

## Si aparece "No se pudo completar (código …)"

| Código | Qué falló | Qué revisar |
|---|---|---|
| C1 | Falta una variable de las funciones | Settings → Variables and Secrets (Production) y Retry deployment |
| H1 | El Apps Script respondió con error HTTP | Que `HOJA_URL` sea la URL `/exec` de la implementación vigente |
| H2 | El Apps Script no devolvió JSON | Implementación como Aplicación web, "Ejecutar como: Yo", acceso "Cualquier usuario" |
| H3 | El Apps Script rechazó la clave | `HOJA_CLAVE` igual a la propiedad `CLAVE` del script (32+ caracteres) |
| H4 | Error dentro del Apps Script | Ejecuciones del script en Apps Script → Ejecuciones |
| H5 | El Apps Script publicado es una versión vieja (no conoce la acción) | Pegar `hoja-beta/Codigo.gs`, Implementar → Administrar implementaciones → editar → Versión: Nueva versión |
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
- Un correo de Google que no está en Tecnicos ve "no tiene acceso a la beta".
- El botón de Google no responde hasta marcar "Estoy de acuerdo"; al entrar, la columna D de Tecnicos guarda la versión y la fecha.
- Mandar un comentario con `=HYPERLINK("http://x")` y `<script>`: en la hoja queda como texto.
- Un correo sin "sí" en Validador no ve los botones; si los fuerza desde el navegador, recibe "Tu correo no tiene permiso de validador".
- El nombre que aparece en la hoja es el de la pestaña Tecnicos, aunque el navegador mande otro.
- En dos sesiones aprobadas, los cambios y las fotos del lienzo aparecen en ambos dispositivos; al quitar una foto, deja de aparecer en la topología compartida.
- Con dos sesiones editando a la vez, el segundo guardado recibe conflicto y la interfaz permite cargar lo del equipo o publicar la versión local.
- Una foto no puede abrirse sin una sesión aprobada y no tiene enlace público de Google Drive.
- La consola del navegador no muestra errores de CSP (incluido el widget de Turnstile).
