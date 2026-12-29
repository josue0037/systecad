// "Iniciar sesión con Google" en Android. Se pide como audiencia el cliente web
// de la beta (el mismo GOOGLE_CLIENT_ID de Pages), así /api/sesion-app verifica
// el ID token igual que el de la página de entrada. Google acepta la app porque
// existe un cliente OAuth de Android con el paquete y la huella de la llave del APK.
import { GoogleSignin, isSuccessResponse } from "@react-native-google-signin/google-signin";

let configurado = "";

/** Devuelve el ID token, o null si el técnico cerró la ventana de Google. */
export async function credencialGoogle(clienteWeb: string): Promise<string | null> {
  if (configurado !== clienteWeb) {
    GoogleSignin.configure({ webClientId: clienteWeb, scopes: ["email", "profile"] });
    configurado = clienteWeb;
  }
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  // siempre deja elegir la cuenta (un teléfono puede tener varias)
  try { await GoogleSignin.signOut(); } catch { /* no había sesión */ }
  const r = await GoogleSignin.signIn();
  if (!isSuccessResponse(r)) return null;
  return r.data.idToken ?? null;
}

export async function salirGoogle(): Promise<void> {
  try { await GoogleSignin.signOut(); } catch { /* no había sesión */ }
}
