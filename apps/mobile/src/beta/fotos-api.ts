import { pedirBeta } from "./red";
/** Guarda una foto en el almacenamiento privado del lienzo compartido de la beta. */
export async function subirFotoTopologia(data: string): Promise<{ id: string; uri: string }> {
  const r = await pedirBeta("/api/topologia/foto", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ data }) });
  const resultado = await r.json().catch(() => ({})) as { id?: string; uri?: string; error?: string };
  if (!r.ok || !resultado.id || !resultado.uri) throw new Error(resultado.error ?? "No se pudo guardar la foto compartida.");
  return { id: resultado.id, uri: resultado.uri };
}
