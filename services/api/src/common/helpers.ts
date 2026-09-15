/** Convierte un valor Prisma Decimal (o cualquier número) a number JSON-safe.
 *  `null`/`undefined` pasan tal cual. */
export function asNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined) return value as never;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && value !== null && 'toNumber' in value) {
    const n = (value as { toNumber(): number }).toNumber();
    return Number.isNaN(n) ? null : n;
  }
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

/** Serializa un objeto con campos Decimal para respuesta JSON (evita strings). */
export function toJson<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null && typeof value === 'object' && 'toNumber' in value) {
      out[key] = asNumber(value);
    } else {
      out[key] = value;
    }
  }
  return out as T;
}