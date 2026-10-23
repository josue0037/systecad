import React, { useEffect, useRef } from "react";
import { Platform, View } from "react-native";

interface Api {
  render(el: HTMLElement, opciones: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: Api } }

export const SITEKEY = process.env.EXPO_PUBLIC_TURNSTILE_SITEKEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let cargando: Promise<void> | null = null;

function cargar(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  cargando ??= new Promise((listo, fallo) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => listo();
    s.onerror = () => { cargando = null; fallo(new Error("Turnstile no cargó")); };
    document.head.appendChild(s);
  });
  return cargando;
}

/** Casilla anti-bots de Cloudflare. Sin sitekey (desarrollo) no pinta nada. */
export default function Turnstile({ onToken }: { onToken: (token: string | null) => void }) {
  const ref = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== "web" || !SITEKEY) return;
    let id: string | null = null;
    let vivo = true;
    cargar().then(() => {
      const el = ref.current as unknown as HTMLElement | null;
      if (!vivo || !el || !window.turnstile) return;
      id = window.turnstile.render(el, {
        sitekey: SITEKEY,
        language: "es",
        callback: (token: string) => onToken(token),
        "expired-callback": () => onToken(null),
        "error-callback": () => onToken(null),
      });
    }).catch(() => onToken(null));
    return () => { vivo = false; if (id) window.turnstile?.remove(id); };
  }, [onToken]);
  return SITEKEY ? <View ref={ref} style={{ minHeight: 70 }} /> : null;
}
