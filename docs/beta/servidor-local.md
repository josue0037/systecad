# Servidor propio: dónde se guardan los datos de la beta

La app sigue en Cloudflare Pages (`systecad.yskrow.com`). El servidor Ubuntu de
la oficina solo guarda datos: hoy el **feedback** y las **validaciones** (antes
iban a la hoja de Google). La hoja sigue siendo la lista de acceso: quién entra,
su nombre y si es validador (pestaña Tecnicos).

```
Técnico ──▶ systecad.yskrow.com (Pages)
              │ la función revisa la sesión de Google y pregunta nombre/permiso a la hoja
              ▼
            https://systecad-datos.yskrow.com/api/beta/…   (Authorization: Bearer SERVIDOR_CLAVE)
              │ Cloudflare Tunnel: sin abrir puertos en el módem
              ▼
            Servidor Ubuntu ── docker compose: tunel (cloudflared) → api (NestJS) → db (PostgreSQL)
```

El navegador nunca habla con el servidor ni ve la clave. Si el servidor no está
configurado en Pages, todo sigue yendo a la hoja como antes, así que se puede
cambiar sin cortar nada.

## 1. Instalar Docker en el servidor (una vez)

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER     # sal y vuelve a entrar por SSH para que aplique
docker --version
```

## 2. Crear el túnel en Cloudflare

> El túnel se crea en la **cuenta de Cloudflare que tiene el dominio `yskrow.com`**,
> aunque la beta (Pages) esté en otra cuenta. Pages llega a
> `systecad-datos.yskrow.com` por internet como a cualquier otra dirección, así que
> en la cuenta de la beta no se crea nada del túnel: solo se ponen las variables del paso 4.

1. Cloudflare → **Zero Trust → Networks → Tunnels → Create a tunnel** → tipo **Cloudflared**,
   nombre `systecad-servidor`.
2. En "Install and run a connector" elige **Docker** y copia solo el token (lo que va después de `--token`).
   Es `TUNNEL_TOKEN`. No corras el comando que muestra: el túnel lo levanta docker compose.
3. **Public hostname → Add**:
   - Subdomain: `systecad-datos` · Domain: `yskrow.com`
   - Path: `^/api/beta/` (así solo se publican estas rutas; el resto de la API no se ve desde fuera)
   - Service: `HTTP` · URL: `api:3000`

## 3. Levantar el servidor

Los comandos suponen que el repo está clonado en `~/systecad`. Si lo clonaste en
otra carpeta, usa esa ruta en todos los `cd` de esta guía (y en el `crontab` del paso 6);
`find ~ -maxdepth 3 -name docker-compose.yml -path '*deploy/servidor*'` te dice dónde quedó.

```bash
cd ~/systecad && git pull
cd deploy/servidor
cp .env.ejemplo .env
for v in DB_PASSWORD BETA_CLAVE JWT_SECRET JWT_REFRESH_SECRET; do sed -i "s|^$v=.*|$v=$(openssl rand -hex 32)|" .env; done
nano .env                          # pega el TUNNEL_TOKEN
docker compose up -d --build
docker compose ps                  # db, api y tunel en "running"/"healthy"
```

Prueba en el servidor (usa la `BETA_CLAVE` de `.env`):

```bash
source .env && curl -s -H "Authorization: Bearer $BETA_CLAVE" http://127.0.0.1:3000/api/beta/salud
# {"ok":true}
```

Y desde fuera, por el túnel: lo mismo con `https://systecad-datos.yskrow.com/api/beta/salud`.
Sin la clave debe responder `{"ok":false,"error":"clave"}`.

## 4. Conectar Pages y GitHub al servidor

**Cloudflare Pages → systecad → Settings → Variables and Secrets (Production)**:

| Variable | Valor |
|---|---|
| `SERVIDOR_URL` | `https://systecad-datos.yskrow.com` |
| `SERVIDOR_CLAVE` (secreto) | la `BETA_CLAVE` de `.env` |

Luego **Deployments → Retry deployment** del último de `main` para que tome las variables.

**GitHub → Settings → Secrets and variables → Actions**: agrega `SERVIDOR_URL` y
`SERVIDOR_CLAVE` con los mismos valores. La acción "Validaciones de la beta" los
prefiere sobre `HOJA_URL`/`HOJA_CLAVE`.

Desde ese momento, un comentario o una validación nueva queda en la base de datos
del servidor. Lo que ya estaba en la hoja se queda ahí; si hay validaciones
"pendiente" en la hoja, corre la acción a mano **antes** de poner los secretos
para que no se queden fuera.

## 5. Ver los datos

```bash
cd ~/systecad/deploy/servidor
docker compose exec db psql -U systecad -c 'select fecha, nombre, tipo, ficha, texto from feedback_beta order by fecha desc limit 20;'
docker compose exec db psql -U systecad -c 'select fecha, nombre, ficha, decision, estado_pr from validacion_beta order by fecha desc limit 20;'
```

## Técnicos: quién entra a la beta

La lista de acceso vive en la tabla `tecnico_beta` del servidor (antes era la
pestaña Tecnicos de la hoja). Solo entra quien está ahí, y su nombre es el que
firma comentarios, validaciones y versiones; el técnico no lo puede cambiar.
Se maneja en el servidor con `tecnicos.sh`:

```bash
cd ~/systecad/deploy/servidor
./tecnicos.sh agregar correo@gmail.com "Nombre Apellido" validador   # sin "validador" solo puede ver y comentar
./tecnicos.sh validador correo@gmail.com no                           # quitar o dar (si) el permiso de validar
./tecnicos.sh nombre correo@gmail.com "Nombre nuevo"
./tecnicos.sh quitar correo@gmail.com                                 # ya no entra; su sesión se cierra al abrir la app
./tecnicos.sh lista                                                   # incluye qué versión de los términos aceptó y cuándo
```

El correo es el de la cuenta de Google con la que entra (se guarda en minúsculas).
Los cambios aplican en la siguiente petición del técnico, sin reiniciar nada.

## Lienzo común de Práctica

Una sola topología que comparten todos los técnicos (tabla `topologia_practica`,
con revisión para detectar dos guardados a la vez) y sus fotos (tabla
`foto_practica`, de hasta 750 KB). Las fotos que llevan una semana sin aparecer
en la topología se borran solas al guardar. Ver quién guardó la última vez:

```bash
docker compose exec db psql -U systecad -c 'select revision, autor_nombre, actualizado, length(datos) bytes from topologia_practica;'
```

## Nodos compartidos

Un validador (columna Validador de la pestaña Tecnicos) comparte un nodo desde Mis nodos y queda como versión 1. Todos lo ven en solo lectura, salvo que se restrinja a algunos técnicos. Ver qué hay guardado:

```bash
docker compose exec db psql -U systecad -c 'select n.nombre, n.version_actual, n.visibilidad, v.aprobado_nombre, v.fecha from nodo_compartido n join version_nodo v on v.nodo_id = n.id and v.numero = n.version_actual;'
```

Sin `SERVIDOR_URL` y `SERVIDOR_CLAVE` en Pages, la sección Compartidos no aparece en la app.

Avance por etapas:

| Etapa | Qué hace | Estado |
|---|---|---|
| 1 | `compararNodos` en `packages/core/src/versiones`: lista qué cambió entre dos versiones (equipos, cables, puertos, configuración, color elegido a mano) | Lista (PR #41) |
| 2 | Tablas `nodo_compartido`, `version_nodo`, `acceso_nodo`; rutas `/api/beta/nodos`; sección Compartidos en Mis nodos en solo lectura; Compartir para validadores | Lista (PR #42) |
| 3 | Propuestas de cambio con fotos que revisa un validador (se guarda quién propone y quién valida), y reportes u observaciones de campo con Descartar | Siguiente |

Reportes y observaciones abiertos (las fotos se guardan en la tabla `foto_beta` y entran en el respaldo; lo descartado se borra a los 90 días):

```bash
docker compose exec db psql -U systecad -c 'select a.fecha, n.nombre, a.tipo, a.motivo, a.objetivo_nombre, a.autor_nombre, a.texto, (select count(*) from foto_beta f where f.aviso_id = a.id) fotos from aviso_nodo a join nodo_compartido n on n.id = a.nodo_id where a.descartado is null order by a.fecha desc limit 20;'
```

Propuestas de cambio (las rechazadas o retiradas se borran con sus fotos a los 90 días; las aprobadas se quedan como documentación de la versión):

```bash
docker compose exec db psql -U systecad -c 'select p.fecha, n.nombre, p.base, p.estado, p.autor_nombre, p.revisado_nombre, p.version_creada, p.resumen from propuesta_nodo p join nodo_compartido n on n.id = p.nodo_id order by p.fecha desc limit 20;'
```

## 6. Actualizar y respaldar

```bash
cd ~/systecad && git pull && cd deploy/servidor && docker compose up -d --build   # aplica migraciones solas
./respaldar.sh                       # copia de la base en ~/respaldos-systecad (guarda 14)
```

Para el respaldo diario: `crontab -e` y agrega
`30 2 * * * ~/systecad/deploy/servidor/respaldar.sh`.

## Si aparece "No se pudo completar (código S…)"

| Código | Qué falló | Qué revisar |
|---|---|---|
| S1 | El servidor no contestó o respondió con error | `docker compose ps` y `docker compose logs api` en el servidor |
| S2 | Cloudflare no llegó al servidor (túnel caído) | `docker compose logs tunel`; en Zero Trust el túnel debe estar "Healthy" |
| S3 | El servidor rechazó la clave | `SERVIDOR_CLAVE` en Pages igual a `BETA_CLAVE` en `.env` (32+ caracteres) |
| S4 | El servidor no aceptó los datos | `docker compose logs api` |

## Problemas que ya se presentaron al instalar

| Síntoma | Causa | Solución |
|---|---|---|
| `cd ~/systecad: No such file or directory` | El repo se clonó en otra carpeta | Usa la ruta real del clon (ver el paso 3) |
| `systecad-datos.yskrow.com` no resuelve o da error 1016 | El registro DNS del subdominio no apunta al túnel | En la cuenta del dominio, el CNAME `systecad-datos` debe apuntar a `<id-del-túnel>.cfargotunnel.com` (con ese sufijo) y estar con la nube naranja (Proxied). Al agregar el Public hostname desde el túnel se crea solo; si lo hiciste a mano, revisa el sufijo |
| La beta (Pages) está en otra cuenta de Cloudflare | Es normal | Túnel y DNS en la cuenta del dominio; en la cuenta de Pages solo `SERVIDOR_URL` y `SERVIDOR_CLAVE` |
| Check "Workers Builds: systecad" en rojo en los PR ("This Worker does not exist on your account") | Una conexión de Workers Builds con el repo, creada sin querer en Cloudflare. El sistema no usa Workers | Quítala en Workers & Pages → Worker `systecad` → Settings → Builds. Si se queda, no bloquea nada |
