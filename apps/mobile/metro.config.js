// Configuración de Metro para el monorepo pnpm: los node_modules reales viven
// en la raíz del workspace (apps/mobile/node_modules son symlinks hacia
// ../../node_modules/.pnpm/...). Sin watchFolders, Metro no vigila esas rutas
// y el export falla con "Failed to get the SHA-1 for: .../node_modules/...".
// Expo combina este archivo con su configuración por defecto.
const path = require('node:path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..', '..');

module.exports = {
  watchFolders: [workspaceRoot],
  resolver: {
    nodeModulesPaths: [
      path.resolve(projectRoot, 'node_modules'),
      path.resolve(workspaceRoot, 'node_modules'),
    ],
  },
};
