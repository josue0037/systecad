# Beta web: configuración (una sola vez)

La beta es un sitio estático en Cloudflare Pages, detrás de Cloudflare Access.
El feedback y las validaciones van a una hoja de Google a través de las
funciones de `apps/mobile/functions/api/`. Nada de esto guarda secretos en el
repo ni en el navegador.

```
Técnico ──Access (Google o código)──▶ systecad.yskrow.com
                                        ├─ sitio estático (catálogo, lienzo, feedback)
                                        └─ /api/estado · /api/feedback · /api/validacion
                                              │ verifica el token de Access y Turnstile
                                              ▼
                                        Apps Script (clave compartida) ──▶ Hoja de Google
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
5. Las pestañas Feedback, Tecnicos y Validaciones se crean solas con el primer uso.
6. **Tecnicos**: cuando apruebes a alguien en Access, regístralo aquí con su
   correo (columna A), su nombre (B) y "sí" en Validador (C) si puede validar
   fichas. Ese nombre es el que aparece en cada comentario y validación: la
   beta no deja que el técnico lo escriba, así nadie puede firmar como otro.
   Si un correo no está registrado, sus comentarios se guardan con el correo
   como nombre y no puede validar. Para quitar el permiso de validar, borra el
   "sí"; no hace falta publicar nada.

Cuando cambies `Codigo.gs`, vuelve a pegarlo y usa **Implementar → Gestionar
implementaciones → Editar → Nueva versión** para conservar la misma URL.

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
| `EXPO_PUBLIC_VERSION` | la versión que publicas, p. ej. `0.1.0` |
| `EXPO_PUBLIC_TURNSTILE_SITEKEY` | el Site Key de Turnstile |

Variables de las **funciones** (mismas pantallas; las marcadas como secreto, tipo *Secret*):

| Variable | Valor |
|---|---|
| `ACCESS_TEAM_DOMAIN` | tu equipo de Zero Trust, p. ej. `compuzells.cloudflareaccess.com` |
| `ACCESS_AUD` | el *Application Audience (AUD) Tag* de la aplicación de Access (paso 4) |
| `HOJA_URL` | la URL `/exec` del Apps Script |
| `HOJA_CLAVE` (secreto) | la clave del paso 1.3 |
| `TURNSTILE_SECRET` (secreto) | el Secret Key de Turnstile |

Si falta cualquiera de estas, las funciones responden "No se pudo completar" y
no guardan nada (fallan cerradas).

**Custom domains → Set up a domain**: `systecad.yskrow.com`.

`public/_headers` ya trae la política de seguridad (CSP sin `unsafe-eval`, HSTS,
`nosniff`, sin iframes ajenos) y la caché larga de los archivos con hash.

## 4. Cloudflare Access

Zero Trust → **Access → Applications → Add → Self-hosted**:
- Dominios: `systecad.yskrow.com` y `*.<proyecto>.pages.dev` (vistas previas).
- Proveedores: Google y One-time PIN.
- Duración de sesión: 24 h.
- Política "Beta técnicos": *Allow* → *Emails* → los correos aprobados.
- Copia el **AUD tag** (Overview de la aplicación) para `ACCESS_AUD`.

Aprobar a alguien es agregar su correo a esa política. Quitarlo es borrarlo y
revocar sus sesiones (Access → Users).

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

## Probar antes de abrirlo a los técnicos

En la vista previa de Pages (también detrás de Access):
- Sin sesión, el sitio y `/api/estado` muestran el login de Access.
- Mandar un comentario con `=HYPERLINK("http://x")` y `<script>`: en la hoja queda como texto.
- Un correo sin "sí" en Validador no ve los botones; si los fuerza desde el navegador, recibe "Tu correo no tiene permiso de validador".
- El nombre que aparece en la hoja es el de la pestaña Tecnicos, aunque el navegador mande otro.
- La consola del navegador no muestra errores de CSP (incluido el widget de Turnstile).
