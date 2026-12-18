import type { ReactNode } from "react";

/** En web la página ya queda dentro de la ventana; no hace falta margen. */
export default function MarcoSeguro({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
