const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { parse } = require('../services/api/node_modules/dotenv');
const config = parse(fs.readFileSync('packages/db/.env'));
const url = new URL(config.DIRECT_URL || config.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Prueba exclusiva de PostgreSQL local');
const migration = fs.readFileSync('packages/db/prisma/migrations/20260923210000_catalogo_general/migration.sql','utf8').replace(/^\uFEFF?BEGIN;/, '').replace(/COMMIT;\s*$/, '');
const sql = `BEGIN;
INSERT INTO nodo (id,nombre_nodo,latitud,longitud,updated_at) VALUES ('99999999-0000-0000-0000-000000000001','Fixture catálogo',0,0,now()),('99999999-0000-0000-0000-000000000002','Fixture catálogo 2',0,0,now());
INSERT INTO diagrama_topologia (id,id_nodo_fk,nombre,updated_at) VALUES ('test_global_1','99999999-0000-0000-0000-000000000001','Fixture',now()),('test_global_2','99999999-0000-0000-0000-000000000002','Fixture',now());
INSERT INTO catalogo_topologia (id,id_diagrama_fk,categoria,nombre,id_padre) VALUES
('test_global_1:c','test_global_1','CLASIFICACION','Test categoría',NULL),('test_global_2:c','test_global_2','CLASIFICACION',' test  categoría ',NULL),
('test_global_1:t','test_global_1','TIPO_DISPOSITIVO','Test tipo','c'),('test_global_2:t','test_global_2','TIPO_DISPOSITIVO','TEST TIPO','c');
INSERT INTO modelo_dispositivo_topologia (id,id_diagrama_fk,nombre,id_clasificacion_catalogo,id_tipo_catalogo,marca,modelo) VALUES
('test_global_1:m','test_global_1','Nombre A','c','t','AcmeFixture','X1'),('test_global_2:m','test_global_2','Nombre B','c','t',' acmefixture ',' x1 ');
CREATE TEMP TABLE counts_before AS SELECT (SELECT count(*) FROM dispositivo_topologia) AS devices,(SELECT count(*) FROM modelo_dispositivo_topologia) AS models;
${migration}
DO $$ BEGIN
 IF (SELECT count(DISTINCT id_catalogo_general_fk) FROM modelo_dispositivo_topologia WHERE id LIKE 'test_global_%:m') <> 1 THEN RAISE EXCEPTION 'No consolida modelos equivalentes'; END IF;
 IF (SELECT count(*) FROM entrada_catalogo_general WHERE nombre ILIKE '%test%categor%') <> 1 THEN RAISE EXCEPTION 'No consolida categorías'; END IF;
 IF (SELECT count(*) FROM modelo_dispositivo_topologia) <> (SELECT models FROM counts_before) THEN RAISE EXCEPTION 'Se alteraron filas anteriores'; END IF;
 IF (SELECT count(*) FROM dispositivo_topologia) <> (SELECT devices FROM counts_before) THEN RAISE EXCEPTION 'Se alteraron instancias'; END IF;
 IF EXISTS (SELECT 1 FROM modelo_dispositivo_topologia WHERE id_catalogo_general_fk IS NULL) THEN RAISE EXCEPTION 'Referencia faltante'; END IF;
END $$;
ROLLBACK;`;
const result = spawnSync('psql', ['-X','-v','ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8', windowsHide: true, env: { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGDATABASE: url.pathname.slice(1), PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGCONNECT_TIMEOUT: '5' } });
if (result.status !== 0) { console.error(result.stderr || result.error?.message); process.exitCode = 1; }
else console.log('PASS: migración aditiva, deduplicación de categorías/modelos, referencias completas y filas originales intactas; ROLLBACK');
