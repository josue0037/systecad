// Helpers seguros para secretos JWT.
// En producción NO se admite fallback: firmar tokens con secretos conocidos o
// de debug (dev-only-*) convierte el JWT en falsificable por cualquiera.
// Si falta la variable en prod, la app se niega a arrancar.
const DEV_ACCESS = 'dev-only-change-me';
const DEV_REFRESH = 'dev-only-refresh-change-me';

function requireSecret(envValue: string | undefined, envName: string): string {
  if (envValue && envValue.length >= 16) return envValue;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `Falta variable de entorno ${envName} (o es demasiado corta) — arranque rechazado en producción`,
    );
  }
  return envName === 'JWT_SECRET' ? DEV_ACCESS : DEV_REFRESH;
}

export const jwtSecret = (): string => requireSecret(process.env.JWT_SECRET, 'JWT_SECRET');
export const refreshSecret = (): string =>
  requireSecret(process.env.JWT_REFRESH_SECRET, 'JWT_REFRESH_SECRET');