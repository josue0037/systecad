// Web: se entra con la página /entrar (Google Identity Services). Esto solo existe en la app nativa.
export async function credencialGoogle(_clienteWeb: string): Promise<string | null> {
  throw new Error("Solo en la app nativa.");
}
export async function salirGoogle(): Promise<void> { /* web: no aplica */ }
