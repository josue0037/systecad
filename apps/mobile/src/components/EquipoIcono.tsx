import React, { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { iconoValido } from '@compuzells/core';

/** Biblioteca SVG del producto: trazo uniforme de 1.8 px sobre cuadrícula 24×24. */
const trazos: Record<string, string> = {
  router: '<rect x="3" y="12" width="18" height="8" rx="2"/><path d="M7 12V4m10 8V4M7 16h.01M11 16h.01"/>',
  network: '<rect x="8" y="2" width="8" height="6" rx="1"/><path d="M12 8v5M4 17v-4h16v4"/><rect x="1" y="17" width="6" height="5" rx="1"/><rect x="9" y="17" width="6" height="5" rx="1"/><rect x="17" y="17" width="6" height="5" rx="1"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 7h6m-6 10h6"/>',
  battery: '<rect x="2" y="6" width="18" height="12" rx="2"/><path d="M23 10v4M6 12h3m5-3v6m-3-3h6"/>',
  plug: '<path d="M8 2v6m8-6v6M5 8h14v3a7 7 0 0 1-14 0Zm7 10v4"/>',
  cable: '<path d="M5 2v4m-3 0h6v5H2Zm3 5v5a4 4 0 0 0 8 0V7a4 4 0 0 1 8 0v6m-3 0h6v5h-6Zm3 5v4"/>',
  shield: '<path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Zm-5 9 3 3 7-7"/>',
  tower: '<path d="m7 22 5-17 5 17M9 15h6m-7 4h8M7 3a7 7 0 0 0 0 8m10-8a7 7 0 0 1 0 8"/>',
  camera: '<path d="m9 4-2 3H3v14h18V7h-4l-2-3Z"/><circle cx="12" cy="13" r="4"/>',
  box: '<path d="m12 2 10 5v10l-10 5-10-5V7Zm0 10 10-5M12 12 2 7m10 5v10M7 4.5l10 5"/>',
  chart: '<path d="M3 3v18h18M7 17v-5m5 5V7m5 10V3"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  clipboard: '<rect x="4" y="4" width="16" height="18" rx="2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M8 11h8m-8 5h8"/>',
  edit: '<path d="m15 3 6 6M3 21l6-1L22 7l-5-5L4 15Zm0 0 6-1"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 16h12l1-16M10 10v8m4-8v8"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/>',
  pin: '<path d="M20 9c0 6-8 13-8 13S4 15 4 9a8 8 0 0 1 16 0Z"/><circle cx="12" cy="9" r="3"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9 8a3 3 0 1 1 5 3l-2 2v1m0 3h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  warning: '<path d="m12 2 11 20H1Zm0 6v6m0 4h.01"/>',
};

export function EquipoIcono({ valor = 'router', size = 22, color = '#334155' }: { valor?: string | null; size?: number; color?: string }) {
  const [fallo, setFallo] = useState(false);
  useEffect(() => setFallo(false), [valor]);
  const esUrl = !fallo && !!valor && !trazos[valor] && iconoValido(valor);
  const tinta = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#334155';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${tinta}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${trazos[valor ?? ''] ?? trazos.router}</svg>`;
  return <Image accessibilityLabel={valor ?? 'Equipo'} source={{ uri: esUrl ? valor! : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size }} resizeMode="contain" onError={() => setFallo(true)} />;
}
