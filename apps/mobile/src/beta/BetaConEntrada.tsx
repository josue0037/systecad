// Raíz de la beta. En web la puerta es la página /entrar (Pages), así que se
// abre BetaApp directo. En la app nativa, sin sesión guardada se muestra la
// pantalla de entrada; si la sesión vence o el técnico sale, se vuelve a ella.
import React, { useEffect, useState } from "react";
import BetaApp from "./BetaApp";
import EntrarApp from "./EntrarApp";
import { alPedirEntrada, esApp, haySesionApp } from "./red";

export default function BetaConEntrada() {
  const [conSesion, setConSesion] = useState(haySesionApp);
  useEffect(() => alPedirEntrada(() => setConSesion(false)), []);
  if (esApp && !conSesion) return <EntrarApp onEntrar={() => setConSesion(true)} />;
  return <BetaApp />;
}
