// Ensayo transaccional sobre PostgreSQL local: siempre ROLLBACK.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { parse } = require('../services/api/node_modules/dotenv');
const config = parse(fs.readFileSync('packages/db/.env'));
const url = new URL(config.DIRECT_URL || config.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Esta prueba solo admite PostgreSQL local');
const sql = `BEGIN;
CREATE TEMP TABLE catalogo_antes AS SELECT id, tipo_dispositivo::text AS tipo, clasificacion::text AS capa FROM catalogo_dispositivo;
${fs.readFileSync('packages/db/prisma/migrations/20260918120000_catalogo_dinamico/migration.sql', 'utf8')}
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM catalogo_antes a FULL JOIN catalogo_dispositivo c USING (id) WHERE a.id IS NULL OR c.id IS NULL OR a.tipo <> c.tipo_dispositivo OR a.capa <> c.clasificacion) THEN
    RAISE EXCEPTION 'La migración cambió registros existentes';
  END IF;
  IF (SELECT count(*) FROM tipo_dispositivo) <> 15 THEN RAISE EXCEPTION 'Faltan tipos'; END IF;
END $$;
ROLLBACK;
`;
const result = spawnSync('psql', ['-X', '-v', 'ON_ERROR_STOP=1'], {
  input: sql, encoding: 'utf8', env: { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGDATABASE: url.pathname.slice(1), PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGCONNECT_TIMEOUT: '5' },
});
process.stdout.write(result.stdout || '');
process.stderr.write(result.stderr || '');
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
