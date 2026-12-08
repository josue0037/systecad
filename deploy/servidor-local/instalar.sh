#!/usr/bin/env bash
# Instala la beta de Systecad como servicio en Ubuntu Server. Se corre una vez.
# Uso:  ~/systecad/deploy/servidor-local/instalar.sh
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
USUARIO="$(id -un)"

# 1. Node 22.18 o más nuevo (carga los .ts de functions/ sin compilar)
if ! command -v node >/dev/null || ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)'; then
  echo "Instalando Node 22 (NodeSource)…"
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
NODE="$(command -v node)"
sudo corepack enable

# 2. Variables (secretos) en /etc/systecad/beta.env, solo legibles por root y por ti
sudo mkdir -p /etc/systecad
if [ ! -f /etc/systecad/beta.env ]; then
  sudo cp "$REPO/deploy/servidor-local/beta.env.ejemplo" /etc/systecad/beta.env
  sudo chown root:"$USUARIO" /etc/systecad/beta.env
  sudo chmod 640 /etc/systecad/beta.env
  echo ">> Llena /etc/systecad/beta.env (sudo nano /etc/systecad/beta.env) y vuelve a correr este script."
  exit 0
fi

# 3. Servicio systemd
sed -e "s|@USUARIO@|$USUARIO|g" -e "s|@REPO@|$REPO|g" -e "s|@NODE@|$NODE|g" \
  "$REPO/deploy/servidor-local/systecad-beta.service" | sudo tee /etc/systemd/system/systecad-beta.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable systecad-beta

# 4. Build y arranque
"$REPO/deploy/servidor-local/actualizar.sh" --sin-pull
