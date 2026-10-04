// Metro no emite el worker ESM referenciado por MapLibre. Copiar tras cada export.
import { copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
for (const asset of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs', 'maplibre-gl.css']) {
  await copyFile(
    require.resolve(`maplibre-gl/dist/${asset}`),
    new URL(`./dist/${asset}`, import.meta.url),
  );
  console.log(`MapLibre: ${asset} copiado a dist/`);
}
