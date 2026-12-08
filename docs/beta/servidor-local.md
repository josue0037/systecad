# Beta en el servidor propio (Ubuntu Server + Tailscale)

La misma beta que corre en Cloudflare Pages, pero en tu servidor. `apps/mobile/servidor-beta.mjs`
hace lo que hacía Pages: sirve `dist/`, aplica `public/_headers` (CSP, caché) y corre las
funciones de `functions/` (la puerta de sesión con Google y `/api/*`). La hoja de Google, el
Apps Script y el login funcionan igual; solo cambia la dirección.

```
Técnico ──HTTPS──▶ Tailscale Serve / Funnel (o Cloudflare Tunnel) ──▶ 127.0.0.1:8788
                                                                     servidor-beta.mjs (systemd)
                                                                     ├─ dist/ + _headers
                                                                     └─ functions/ ──▶ Apps Script ──▶ Hoja
```

## 1. Instalar (una vez)

En el servidor, dentro del repo que ya clonaste:

```bash
cd ~/systecad
git pull
./deploy/servidor-local/instalar.sh      # instala Node 22 si falta y crea /etc/systecad/beta.env
sudo nano /etc/systecad/beta.env         # llena las variables (abajo)
./deploy/servidor-local/instalar.sh      # segunda vez: crea el servicio, construye y arranca
```

Variables de `/etc/systecad/beta.env` (los mismos valores que tenía Cloudflare Pages):

| Variable | Valor |
|---|---|
| `ORIGEN_PUBLICO` | La dirección con la que entran los técnicos, p. ej. `https://servidor.tu-tailnet.ts.net` (la ves con `tailscale status --json \| grep DNSName` o en el paso 2) |
| `EXPO_PUBLIC_TURNSTILE_SITEKEY` | Site Key de Turnstile |
| `GOOGLE_CLIENT_ID`, `SESION_SECRETO`, `HOJA_URL`, `HOJA_CLAVE`, `TURNSTILE_SECRET` | Igual que en `configuracion.md` |

Prueba local: `curl -I http://127.0.0.1:8788/` debe responder `302` hacia `/entrar`.

## 2. Publicarla con Tailscale

Requisito en el [panel de Tailscale](https://login.tailscale.com/admin/dns): MagicDNS y
**HTTPS Certificates** activados.

**Solo para la tailnet** (cada técnico instala Tailscale y lo invitas):

```bash
sudo tailscale serve --bg 8788
```

**Pública en internet** (los técnicos entran sin instalar nada; el login con Google sigue filtrando):

```bash
sudo tailscale funnel --bg 8788
```

La primera vez, Funnel te da un enlace para permitirlo en la política de la tailnet.
`tailscale serve status` muestra la dirección (`https://<servidor>.<tailnet>.ts.net`); ponla en
`ORIGEN_PUBLICO` y reinicia: `sudo systemctl restart systecad-beta`.
Para apagarla: `sudo tailscale serve reset` (o `sudo tailscale funnel reset`).

## 3. Agregar la dirección nueva a Google y Turnstile

Sin esto el botón de Google no aparece y el feedback falla:

- **Google Cloud → Credenciales → tu ID de cliente → Orígenes autorizados de JavaScript**:
  agrega `https://<servidor>.<tailnet>.ts.net`.
- **Cloudflare → Turnstile → tu widget → Hostnames**: agrega `<servidor>.<tailnet>.ts.net`.

## 4. Actualizar a la última versión de main

```bash
~/systecad/deploy/servidor-local/actualizar.sh
```

Baja `main`, construye y reinicia (pide tu contraseña de sudo para reiniciar). Las pestañas
abiertas ven el aviso "Hay una versión nueva" como en Pages.

## Diferencias con Cloudflare Pages

- **Límite por IP**: el servidor bloquea 10 minutos a una IP que haga más de 5 POST a `/api/`
  en un minuto (`LIMITE_POST_POR_MINUTO` lo cambia). Con Funnel ya no está la regla del WAF de Cloudflare.
- **Sin vistas previas por PR**: el servidor sirve lo que tenga `main` al correr `actualizar.sh`.
- Si prefieres seguir con `systecad.yskrow.com`, el mismo servicio se publica con un Cloudflare
  Tunnel (`cloudflared`) apuntando a `http://127.0.0.1:8788`; ahí `ORIGEN_PUBLICO=https://systecad.yskrow.com`.

## Revisar

```bash
systemctl status systecad-beta          # ¿está corriendo?
journalctl -u systecad-beta -f          # registros; los errores llevan el código C1/H1…/X1 de configuracion.md
```
