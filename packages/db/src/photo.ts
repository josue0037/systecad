/** Valida formato y tamaño de una foto de catálogo sin depender de HTTP. */
export function validatePhotoData(value?: string | null): string | null {
  if (!value) return null;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || value.length > 750000) throw new Error('La foto debe ser JPG, PNG o WebP y menor de 550 KB');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length >= 550 * 1024) throw new Error('La foto debe ser JPG, PNG o WebP y menor de 550 KB');
  const valid = match[1] === 'jpeg' ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    : match[1] === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new Error('El contenido de la foto no coincide con su formato');
  return value;
}
