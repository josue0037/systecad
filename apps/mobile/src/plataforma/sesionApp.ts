// Web: la beta y sus funciones (/api/*) están en el mismo dominio y la sesión
// es una cookie HttpOnly. La app nativa usa sesionApp.native.ts.
export const esApp = false;
export const BASE_BETA = "";
export function tokenApp(): string | null { return null; }
export function guardarTokenApp(_token: string | null): void { /* web: la sesión es la cookie */ }
