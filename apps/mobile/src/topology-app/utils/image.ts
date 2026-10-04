// En web expo-image-picker ignora `quality` y devuelve la foto original
// (varios MB). Como el PUT y la DB aguantan fotos pequeñas, comprimimos en el
// cliente con canvas solo cuando la foto supera el umbral que sí cupo.
export async function comprimirSiNecesario(uri: string): Promise<string> {
  if (uri.length <= 550000) return uri;
  if (typeof document === "undefined") return uri;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("No se pudo leer la imagen para comprimirla."));
    i.src = uri;
  });
  const MAX = 1600;
  const escala = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
  const alto = Math.max(1, Math.round(img.naturalHeight * escala));
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) return uri;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, ancho, alto);
  let out = canvas.toDataURL("image/jpeg", 0.72);
  if (out.length > 750000) out = canvas.toDataURL("image/jpeg", 0.5);
  return out;
}