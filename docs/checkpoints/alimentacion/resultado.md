# Alimentación eléctrica · checkpoint local

Fecha: 2026-10-08. Rama: `feat/alimentacion-lineas`, creada desde `feat/visualizador-f2b-vistas`. Sin remoto configurado; no se hizo merge a `main`.

## Entrega por fase

| Fase | Commit | Resultado |
| --- | --- | --- |
| 1. Esquema y fichas | `8a7d114` | Roles, vistas, ajustes y 17 fichas validadas por Zod. Importador idempotente preparado. |
| 2. Motor | `08324e6` | Grafo de energía CA/CD/PoE, procedencia, pares completos y reglas. Nueve escenarios unitarios y presupuesto de corriente. |
| 3. Lienzo | `896b835` | Paleta, cuerpos SVG, voltaje y origen en línea/conectores, avisos al abrir y resumen de potencia. |
| 4. Contenido | `a96c788` | Ayuda «Cómo se alimenta» y dos escenarios de capacitación preparados. |

Las correcciones de verificación posteriores a los cuatro commits quedan en el commit final de este checkpoint.

## Comprobación

- `pnpm test`: 164 pruebas de core y 80 de API, todas pasan.
- `pnpm typecheck`: cuatro paquetes correctos.
- Validación local del importador: 17 fichas válidas, sin conexión a BD.
- Validación local del seed: «Sitio con CFE» (6 equipos, 6 cables) y «Sitio solar» (3 equipos, 4 cables), sin conexión a BD.
- Capturas Playwright de [1440×900](lienzo-1440x900.png), [390×844](lienzo-390x844.png) y [531×613](lienzo-531x613.png), con sus variantes `-ajustado`.
- Nueve capturas `escenario-01.png` a `escenario-09.png`; sus datos de topología y catálogo se simularon en el navegador para no modificar la BD. El inicio de sesión sí usó la API local. No hubo errores de página.
- `pnpm audit --offline`: 9 avisos en dependencias existentes (2 moderados, 3 altos, 4 críticos); no se agregaron dependencias.

El guardado y recarga reales del escenario completo siguen pendientes de importar las fichas y crear los nodos de capacitación en la BD. La API tiene pruebas de persistencia y de ajustes, pero las capturas no prueban ese ciclo con la BD real.

## Fichas y fuentes

| Ficha | Fuente oficial |
| --- | --- |
| `linea-cfe` | [CFE](https://sisproter.cfe.mx/sisprotergob/documentos/proasol.pdf) |
| `linea-cd-bateria-solar` | [Phoenix Contact](https://www.phoenixcontact.com/en-pc/products/fuse-modular-terminal-block-pt-6-fsi-c-led-48-3212175) |
| `contacto-doble` | [VOLTECK/Truper, 127 V y 15 A](https://www.truper.com/ficha_tecnica/Contacto-duplex-2-polos-3-hilos-Standard-blanco-Volteck.html) |
| `regleta-6-tomas` | [VOLTECK/Truper, 127 V y 15 A](https://www.truper.com/ficha_tecnica/Multicontacto-aterrizado-ovalado-6-entradas-Volteck-9048.html) |
| `bloque-distribucion-cd-6` | [Blue Sea Systems 5025](https://www.bluesea.com/products/5025) |
| `eliminador-cd-generico` | [MEAN WELL](https://www.meanwell.com/productPdf.aspx?i=675) |
| `inyector-poe-fuente-generico` | [TP-Link](https://www.tp-link.com/us/business-networking/accessory/tl-poe4824g/) |
| `convertidor-cd-12-24` | [MEAN WELL SD-25](https://www.meanwell.com/Upload/PDF/sd-25/sd-25-spec.pdf) |
| `convertidor-cd-12-9` | [Pololu D24V22F9](https://www.pololu.com/product/2861) |
| `eliminador-hex-s-24v-1-2a` | [MikroTik hEX S](https://mikrotik.com/product/hex_s) |
| `eliminador-rb4011-24v-1-5a` | [MikroTik](https://mikrotik.com/product/saw36_240_1500_power_supply) |
| `eliminador-tl-wr840n-9v-0-6a` | [TP-Link](https://www.tp-link.com/br/service-provider/wifi-router/tl-wr840n-w/v6/) |
| `inyector-litebeam-m5-24v-0-2a` | [Ubiquiti LiteBeam M5](https://store.ui.com/us/en/category/all-wireless/products/lbe-m5-23) |
| `inyector-powerbeam-m2-24v-0-5a` | [Ubiquiti PowerBeam M2](https://store.ui.com/us/en/products/pbe-m2-400) |
| `inyector-cambium-force130-24v` | [Cambium Force L](https://brandcentral.cambiumnetworks.com/asset/9079ec36-87c3-49b9-9a76-eeaf0f1884f7/Cambium_Networks_data_sheet_ePMP_Force_L-Series.pdf) |
| `inyector-cambium-epmp3000-56v` | [Cambium accesorios](https://www.cambiumnetworks.com/accessories/) |
| `inyector-cambium-force4625-56v` | [Cambium Force 4625](https://www.cambiumnetworks.com/resource/force-4625-quick-start-guide/) |

Todas se importan como `EN_REVISION`. Los modelos genéricos sirven para simular la arquitectura; el equipo concreto, su clavija, calibre y fusible se deben verificar antes de usarlo físicamente. El contacto y la regleta se limitaron a 127 V según sus fichas, y una línea CFE ajustada a 220 V los bloquea.

## Pendientes de datos y aplicación

- Confirmar la variante de LS108G (5 o 9 V) y la alimentación de ONU XC220-G3. No se incluyeron fichas inventadas.
- Decidir si se modelará la alimentación −48 V de OLT; queda fuera de estos escenarios.
- Los inyectores genéricos y las fuentes Cambium requieren confirmar el modelo exacto, el pinout y la corriente del adaptador antes de marcar sus fichas como `VALIDADA`.
- El importador y el seed tienen opción `--apply`, pero **no se ejecutaron**. Comandos preparados: `pnpm --filter @compuzells/db catalogo:alimentacion -- --apply` y, después, `pnpm --filter @compuzells/db catalogo:seed-alimentacion -- --apply`. Requieren autorización explícita y una revisión de los registros existentes.

## Reproducción visual

Con API local en `localhost:3000` y Expo web en `localhost:8082`, ejecutar `node scripts/qa-alimentacion-local.mjs` y `node scripts/qa-alimentacion-escenarios.mjs`. Los scripts interceptan las respuestas de topología y fichas; no escriben datos de prueba en BD.

## Comprobación real de guardado y recarga (2026-10-08, cierre 2026-10-12)

Con autorización del usuario se importaron las 17 fichas y se crearon «Sitio con CFE» y «Sitio solar» en la BD local; esto reemplaza las notas anteriores que decían que el importador y el seed no se habían ejecutado.

Prueba en navegador real (Playwright/Chromium, 2000×1100) contra `localhost:8081` y la API local, sin simular respuestas:

- **Sitio con CFE:** abre con 6 equipos y 6 cables, `SITIO: OPERATIVO` y `TOPOLOGÍA: OPERATIVA`, línea y regleta en «127 V CA · CFE», eliminador en «24 V CD · CFE» e inyector en «56 V CD · CFE». Se arrastró el eliminador 72 px: el `PUT /api/topologia/:id` respondió 200 con la nueva posición, y tras recargar la página la Lista y la API conservan 6 equipos, 6 cables, 0 cables huérfanos y la posición movida. Sin errores de página. Después se devolvieron las posiciones a las del seed.
- **Sitio solar:** abre y recarga con los mismos conteos en la Lista y en la API, sin cables huérfanos ni errores de página. Al momento de la prueba el nodo tenía 4 equipos (alguien agregó un «Contacto doble CA 127 V» sin conectar y movió dos equipos desde la interfaz), por lo que la cabecera mostraba `TOPOLOGÍA: SIN ENERGIA` y un aviso; es el comportamiento esperado para un contacto sin alimentación. No se modificó.
- `pnpm test` (164 de core, 80 de API) y `pnpm typecheck` se repitieron el 2026-10-12 sobre el árbol final: todo pasa.

Observaciones abiertas:

- En la primera pasada, la línea CFE apareció guardada en (11, 13) sin haberla movido. No se reprodujo en dos repeticiones con captura del cuerpo del `PUT`; coincidió con otra sesión editando la BD local, así que se deja como no confirmado.
- El servidor de desarrollo de Expo tarda cerca de 3 minutos en entregar el bundle comprimido (4 s sin compresión). Las pruebas automáticas deben pedirlo sin `Accept-Encoding` o servirlo desde caché.
- Detalles visuales: la sexta toma de la regleta cae sola en una segunda fila y el título del eliminador del hEX S se sale de su caja.

## Cierre de detalles visuales (2026-10-12)

- La regleta dibuja su entrada y sus seis tomas en una sola fila (hasta 7 puertos por fila; la línea CD sigue en dos filas de 6).
- El título de eliminadores, inyectores y convertidores se recorta según el ancho real de la carcasa (`tituloAlimentacion`), así que ya no se sale de la caja.
- Cubierto por `plantillas-alimentacion.spec.ts` (8 pruebas; core pasa a 172). Comprobado en el navegador con la BD real: [sitio-cfe-real-2026-10-12.png](sitio-cfe-real-2026-10-12.png).
- Nota de entorno: `apps/mobile/.env` apunta la API a `192.168.0.116`, que ya no es la IP de este equipo; con ese valor el inicio de sesión en web se queda esperando. No se modificó.

## Un jack, un cable (2026-10-12)

Observación del usuario: en la vida real a una entrada jack se le conecta un solo cable (aunque por dentro lleve dos conductores). Antes había que dibujar dos cables, `dc-p` y `dc-n`.

- `packages/core/src/reglas/cable-par.ts`: si algún extremo es un jack DC, el cable arrastra los dos polos (`conductoresDeCable`). Entre bornes sueltos (MPPT ↔ batería) cada conductor sigue siendo un cable aparte.
- Lienzo: un solo gesto (tocar un polo del jack y el puerto de destino) crea los dos conductores, y deshacer los quita juntos. Entre dos jacks se dibuja y se lista un solo cable, descrito como «CD: un cable con plug (lleva + y −)». «Quitar cable» borra ambos conductores.
- De un jack a bornes (LOAD del MPPT, bloque CD, convertidor) sigue siendo un gesto, pero se ven las dos puntas del cable adaptador. Si se toca el borne de polaridad contraria, el cable completo queda invertido y la regla de polaridad lo bloquea.
- El modelo de datos y el motor no cambian: se siguen guardando dos conductores, así que los nodos existentes y la regla de «ambos polos» siguen igual.
- 12 pruebas nuevas (core: 184). Comprobado en navegador con BD real en un nodo temporal ya borrado (conteos iguales a los de antes): [jack-un-cable-2026-10-12.png](jack-un-cable-2026-10-12.png).

## El eliminador muestra una sola salida (2026-10-12)

Referencia del usuario: un eliminador real tiene un cable con un plug; no se ven dos salidas. En las vistas de alimentación, los dos polos de una salida jack (`dc-p` y `dc-n`) ocupan ahora el mismo lugar y se rotulan una vez como «plug CD». Los bornes (convertidor, línea CD, bloque) siguen separados porque ahí sí van dos puntas. Cubierto en `plantillas-alimentacion.spec.ts` (core: 188). Captura con la BD real: [eliminador-un-plug-2026-10-12.png](eliminador-un-plug-2026-10-12.png).

## Contactos de CA en la línea solar (2026-10-12)

Observación del usuario: faltaba una regleta de la línea solar con salidas de CA para clavijas.

- Ficha nueva `inversor-contactos-12v-300w`: «Inversor solar 12 V con dos contactos CA 120 V (300 W)», basada en el [Samlex PST-300-12](https://www.solacity.com/product/samlex-pst-300-12/) (entrada 10.5–16.5 V CD, 300 W, contacto dúplex). Se conecta a la línea CD de batería/solar y entrega CA en sus dos contactos; para más tomas se le cuelga la regleta de seis. Queda `EN_REVISION`: la fuente es la página de un distribuidor, falta confirmar con la hoja del fabricante.
- Rangos reales de CA: las tomas (contacto doble, regleta) aceptan 100–127 V y los eliminadores e inyectores 100–240 V. Antes exigían al menos 127 V, así que los 110–120 V de un inversor no encendían nada. La regleta sigue rechazando una línea CFE de 220 V.
- La etiqueta de salida («120 V CA · inversor») se muestra en cualquier vista de alimentación, también en este inversor.
- 7 pruebas nuevas en `alimentacion-solar-ca.spec.ts` (core: 196). Con autorización implícita en la petición («agregarlo al catálogo») se ejecutó `catalogo:alimentacion -- --apply` en la BD local: 1 ficha creada y 11 actualizadas por el cambio de rangos, todas `EN_REVISION`.
- Comprobado en navegador con BD real en un nodo temporal ya borrado: [solar-contactos-ca-2026-10-12.png](solar-contactos-ca-2026-10-12.png).

## Energía solar solo con la cadena completa (2026-10-12)

Observación del usuario: la salida de batería/solar solo debe dar corriente cuando existe todo el sistema (paneles, controlador y batería que almacena la energía); nada inventado, todo según manuales y fichas.

Cómo estaba: la «Línea CD de batería/solar» era una fuente por sí sola (se le elegía 12/24/48 V y «origen») y una batería suelta alimentaba cargas para siempre.

Cómo queda:

- **La batería solo sostiene cargas si algo la recarga**: panel → controlador → batería (los dos bornes PV y los dos de batería), un cargador con corriente alterna, u otra batería del banco que sí se recarga. Sin eso se descarga, y el controlador corta la salida por bajo voltaje; el manual del XTRA (`imagenes/_datos/docs/XTRA-N-manual.pdf`) da la desconexión a 11.1 V y el orden de conexión batería → carga → paneles. La batería muestra el aviso «Sin fuente de carga…».
- El controlador conectado a la batería sigue encendiendo su pantalla (así lo indica el manual: la batería va primero), pero su salida LOAD no entrega nada hasta que hay panel.
- **La línea CD ya no es fuente**: es una barra de distribución con entrada (`in-p`/`in-n`) y seis salidas. Reparte lo que recibe de la batería o del LOAD; ya no tiene ajustes de voltaje ni de origen. El origen «solar» se muestra solo si la cadena desde el panel está completa.
- Inversor con contactos: la fuente ahora es la [página del fabricante](https://samlexamerica.com/products/300-watt-pure-sine-wave-inverter-pst-300-12/) (12 V CD, 120 V CA, 300 W, 2 contactos; máximo 16.5 V según su [manual](https://samlexamerica.com/wp-content/uploads/2020/01/11001-PST-300-12-24-1221_Lrez.pdf)). El mínimo de entrada de 10.5 V viene de un distribuidor y queda anotado como pendiente de confirmar.
- Cargador NPB-240: su entrada de CA pasa de «110 V» al rango de su hoja, 90–264 V (antes una línea CFE de 127 V no lo encendía).
- El escenario de capacitación «Sitio solar» del script queda con la cadena real (panel, controlador, batería, línea CD, convertidor, hEX S). **No se aplicó a la BD**: el nodo actual tiene cambios hechos a mano y, con la regla nueva, se ve sin energía hasta que se le agregue la cadena o se vuelva a sembrar.
- Pruebas: `cadena-solar.spec.ts` (11) y 15 pruebas anteriores reescritas para partir de un sistema solar real (`__fixtures__/cadena-solar.ts`). Core: 207; API: 80.
- BD local: se reimportaron las fichas de alimentación (`catalogo:alimentacion -- --apply`). La ficha del cargador es del lote MVP y no se reimportó: en la BD sigue con 110 V hasta que se corra ese importador.
- Navegador con BD real, nodo temporal ya borrado: [cadena completa](cadena-solar-completa-2026-10-12.png) (topología operativa, línea «12 V CD · solar») y [sin panel](cadena-solar-sin-panel-2026-10-12.png) (sin energía, aviso en la batería, línea «Sin alimentación»).

Pendiente de decidir con el usuario: el «eliminador genérico» y el «inyector PoE genérico» son modelos ajustables sin un producto concreto detrás; si la regla es «nada inventado», conviene retirarlos de la paleta y dejar solo los de cada equipo.

## Plug CD y entrada CD: sin forma de fallar (2026-10-12)

Observación del usuario y del informe `docs/informes/2026-10-12-prueba-aprendiz-visualizador.md`: en la vida real hay un plug y una entrada, sin polos que elegir; en la simulación un toque que no atinaba daba error, y el jack respondía como «dc-n / DC − / Polaridad: -».

- **Plug contra entrada siempre conecta bien**: da igual qué polo recibió el toque (`conductoresDeCable` alinea positivo con positivo). Hacia bornes sueltos sí importa cuál se toca, porque ahí el cable se atornilla.
- **Basta tocar el equipo**: con un plug pendiente, tocar el cuerpo del equipo o cualquier otro de sus puertos lo lleva a su única entrada CD (un plug no entra en un RJ45, así que ya no aparece «Conectores incompatibles»). Funciona igual en sentido contrario, de la entrada al único plug de un eliminador.
- **Una sola identidad**: el jack se rotula «entrada CD» en routers e inyector y «plug CD» en eliminadores; ya no aparecen `dc-p` ni `dc-n` en el dibujo, la barra de ayuda, el aviso de jack ocupado, la tarjeta del cable ni la Lista. Al mantener presionado dice «Entrada CD (jack) · Un solo conector: el centro es + y el exterior −».
- 17 pruebas nuevas en `jack-unico.spec.ts` (core: 224; API: 80). Comprobado en navegador con BD real, nodo temporal ya borrado: [plug-entrada-cd-2026-10-12.png](plug-entrada-cd-2026-10-12.png).

Del mismo informe siguen pendientes: el formulario «Puertos físicos» aún lista `dc-p` y `dc-n` por separado; los routers sin energía no muestran letrero propio; y los cables salen del borde de la caja en vez de su jack.

## A la entrada CD de jack solo entra el plug de un eliminador (2026-10-12)

Regla del usuario: un técnico nunca mete dos cables sueltos (`out-p`/`out-n`) en la entrada CD de un MikroTik; siempre se usa el eliminador original.

- Conectar bornes sueltos (LOAD del controlador, línea CD, convertidor, bornes de batería) a una entrada de jack pasa de aviso («usa cable con plug…») a **BLOQUEO `JACK_SOLO_PLUG`**: «A una entrada CD de jack no se le conectan dos cables sueltos: solo entra el plug de un eliminador», con la indicación de usar el eliminador original y, en un sitio solar, sacar la corriente alterna de un inversor conectado a la batería. Aplica a todo jack de entrada: hEX S, RB4011, TL-WR840N y RBGPoE.
- El camino real en un sitio solar queda: panel → controlador → batería → inversor con contactos → eliminador → equipo. El escenario «Sitio solar» del script se actualizó así (sigue sin aplicarse a la BD).
- Corrección encontrada al probar ese camino: un hEX S alimentado por su eliminador no pasaba su voltaje al PoE pasivo de ether5 (el cálculo solo miraba batería y controlador). Ahora pasa los 24 V y enciende, por ejemplo, un LiteBeam M5.
- Pruebas: `jack-solo-plug.spec.ts` (10) y el escenario 10; se reescribieron las pruebas que alimentaban un jack desde bornes. Core: 235; API: 80.
- Navegador con BD real, nodo temporal ya borrado: [jack-solo-plug-2026-10-12.png](jack-solo-plug-2026-10-12.png).

Consecuencia a tener presente: los nodos guardados que alimentan un router por su jack desde LOAD, una línea CD o un convertidor (por ejemplo «QA red completa» y el «Sitio solar» actual) ahora muestran ese cable como bloqueado. El RBGPoE no trae eliminador: para alimentarlo hace falta una fuente con plug (hoy, el eliminador genérico).
