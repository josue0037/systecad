import { colorMedio, medioCable, type FichaModelo } from "@compuzells/core";
import type { Building, CatalogEntry, Connection, Container, DeviceInstance, TopologyDiagram } from "../topology-app/types";

/**
 * Lienzo de ejemplo de la beta: un nodo solar que reparte internet a dos casas,
 * con todos los equipos del catálogo conectados y sin avisos. Se abre solo para
 * ver (no se arrastra ni se edita) y se arma siempre desde cero, así que vuelve
 * a su estado original cada vez que se abre.
 */

type Lugar = { edificio: string; contenedor?: string };
type Equipo = { id: string; modelo: string; en: Lugar; nota?: string; ajustes?: Record<string, string> };

// El nodo va en tres edificios lado a lado: apilados en uno solo medía más de 7000 px de alto
// y en teléfonos esa superficie agotaba la memoria de video.
const NODO_TORRE = "nodo-torre", NODO_ENERGIA = "nodo-energia", NODO_RED = "nodo-red", CASA_A = "casa-a", CASA_B = "casa-b";
const TORRE: Lugar = { edificio: NODO_TORRE, contenedor: "torre" };
const PANELES: Lugar = { edificio: NODO_TORRE, contenedor: "paneles" };
const ENERGIA: Lugar = { edificio: NODO_ENERGIA, contenedor: "energia" };
const RED: Lugar = { edificio: NODO_RED, contenedor: "red" };
const FIBRA: Lugar = { edificio: NODO_RED, contenedor: "fibra" };
const TORRE_2: Lugar = { edificio: NODO_TORRE, contenedor: "torre-2" };
const PANELES_A: Lugar = { edificio: NODO_ENERGIA, contenedor: "paneles-a" };
const PANELES_B: Lugar = { edificio: NODO_ENERGIA, contenedor: "paneles-b" };
const PANELES_C: Lugar = { edificio: NODO_ENERGIA, contenedor: "paneles-c" };
const ENERGIA_2: Lugar = { edificio: NODO_ENERGIA, contenedor: "energia-2" };
const GEL: Lugar = { edificio: NODO_ENERGIA, contenedor: "gabinete-gel" };
const RED_2: Lugar = { edificio: NODO_RED, contenedor: "red-2" };

const EDIFICIOS: { id: string; nombre: string; indicaciones: string; x: number; y: number }[] = [
  { id: NODO_TORRE, nombre: "Ejemplo · Nodo solar: torre", indicaciones: "Paneles y radios del nodo.", x: 40, y: 40 },
  { id: NODO_ENERGIA, nombre: "Ejemplo · Nodo solar: energía", indicaciones: "Controladores, baterías, inversores y distribución de CD.", x: 580, y: 40 },
  { id: NODO_RED, nombre: "Ejemplo · Nodo solar: red", indicaciones: "Regleta, inyectores PoE, routers y el rack de fibra con la OLT.", x: 1120, y: 40 },
  { id: CASA_A, nombre: "Ejemplo · Casa A (CFE con respaldo)", indicaciones: "Cliente con Force 130 y respaldo de batería para el WiFi.", x: 1700, y: 40 },
  { id: CASA_B, nombre: "Ejemplo · Casa B (CFE)", indicaciones: "Cliente con LiteBeam, hEX S y fuentes genéricas.", x: 2240, y: 40 },
];

const CONTENEDORES: { id: string; edificio: string; nombre: string; tipo: string }[] = [
  { id: "torre", edificio: NODO_TORRE, nombre: "Torre", tipo: "ct_torre" },
  { id: "paneles", edificio: NODO_TORRE, nombre: "Soporte de paneles", tipo: "ct_soporte" },
  { id: "energia", edificio: NODO_ENERGIA, nombre: "Rack de energía", tipo: "ct_rack" },
  { id: "red", edificio: NODO_RED, nombre: "Gabinete de red", tipo: "ct_gabinete" },
  { id: "fibra", edificio: NODO_RED, nombre: "Rack de fibra", tipo: "ct_rack" },
  { id: "torre-2", edificio: NODO_TORRE, nombre: "Torre 2", tipo: "ct_torre" },
  { id: "paneles-a", edificio: NODO_ENERGIA, nombre: "Soporte 645 W + 620 W", tipo: "ct_soporte" },
  { id: "paneles-b", edificio: NODO_ENERGIA, nombre: "Soporte 710 W + 150 W", tipo: "ct_soporte" },
  { id: "paneles-c", edificio: NODO_ENERGIA, nombre: "Soporte 520 W flexible", tipo: "ct_soporte" },
  { id: "energia-2", edificio: NODO_ENERGIA, nombre: "Rack de energía 2", tipo: "ct_rack" },
  { id: "gabinete-gel", edificio: NODO_ENERGIA, nombre: "Gabinete del sistema de gel", tipo: "ct_gabinete" },
  { id: "red-2", edificio: NODO_RED, nombre: "Gabinete de red 2", tipo: "ct_gabinete" },
];

const EQUIPOS: Equipo[] = [
  // Paneles en su propio soporte a piso, fuera de la torre; en la torre solo van los radios
  { id: "panel-1", modelo: "panel-longi-hi-mo-x10-540w", en: PANELES },
  { id: "panel-2", modelo: "panel-longi-hi-mo-x10-540w", en: PANELES },
  { id: "epmp3000", modelo: "cambium-epmp-3000", en: TORRE, nota: "AP sectorial para los clientes" },
  { id: "force4625", modelo: "cambium-epmp-force-4625", en: TORRE, nota: "Enlace de 6 GHz hacia el proveedor" },
  { id: "powerbeam", modelo: "ubiquiti-powerbeam-m2-400", en: TORRE },
  { id: "litebeam-1", modelo: "ubiquiti-litebeam-m5-23", en: TORRE },
  { id: "sectorial", modelo: "antena-sectorial-am-5g19-120", en: TORRE },
  { id: "rocket", modelo: "ubiquiti-rocket-5ac-lite", en: TORRE, nota: "Radio de la antena sectorial" },
  // Energía: dos sistemas solares independientes. Controladores, inversores y distribución van en un rack
  // de 24U (justo caben); las baterías, en el piso junto al rack.
  { id: "tracer", modelo: "mppt-80a-voc200-tracer8420an", en: ENERGIA },
  { id: "agm-120", modelo: "bateria-agm-12v-120ah-pl120d12v2", en: { edificio: NODO_ENERGIA } },
  { id: "inv-450", modelo: "inversor-onda-pura-450w-nts450", en: ENERGIA },
  { id: "xtra", modelo: "mppt-40a-voc100-xtra4210n", en: ENERGIA },
  { id: "agm-100", modelo: "bateria-agm-12v-100ah-pl100d12v2", en: { edificio: NODO_ENERGIA } },
  { id: "ipower", modelo: "inversor-ipower-280w-ip35011", en: ENERGIA },
  { id: "linea-cd", modelo: "linea-cd-bateria-solar", en: ENERGIA },
  { id: "bloque", modelo: "bloque-distribucion-cd-6", en: ENERGIA },
  { id: "conv-24", modelo: "convertidor-cd-12-24", en: ENERGIA },
  { id: "conv-9", modelo: "convertidor-cd-12-9", en: ENERGIA },
  // Sistemas solares 3, 4 y 5: cada panel nuevo con su propio XTRA3210N (el XTRA limita la potencia si el panel
  // pasa de 390 W a 12 V). Cada banco recibe a lo más la corriente de carga que acepta: litio 80 A (dos XTRA de
  // 30 A) y gel 40 A (uno). El litio 1 alimenta el inversor de 800 W, que da la corriente del núcleo nuevo.
  // Paneles en tres soportes más; controladores e inversor en un segundo rack (el del gel, en su gabinete).
  // Las baterías van en el piso, como las otras.
  { id: "panel-645", modelo: "panel-longi-hi-mo-x10-645w-bifacial", en: PANELES_A },
  { id: "proteccion-fv", modelo: "centro-carga-cd-800v-supresor-pl16acd", en: ENERGIA_2, nota: "Pastilla y supresor entre el panel y el controlador" },
  { id: "xtra-645", modelo: "mppt-30a-voc100-xtra3210n", en: ENERGIA_2, ajustes: { perfilBateria: "lifepo4" } },
  { id: "panel-520", modelo: "panel-flexible-520w-epl52072m10", en: PANELES_C },
  { id: "xtra-520", modelo: "mppt-30a-voc100-xtra3210n", en: GEL, ajustes: { perfilBateria: "gel" } },
  { id: "panel-150", modelo: "panel-epcom-150w-epl15012", en: PANELES_B },
  { id: "xtra-150", modelo: "mppt-30a-voc100-xtra3210n", en: ENERGIA_2, ajustes: { perfilBateria: "lifepo4" } },
  { id: "litio-200", modelo: "bateria-lifepo4-12v-200ah-li200a12cv", en: { edificio: NODO_ENERGIA } },
  { id: "inv-800", modelo: "inversor-ipower-800w-ip100011", en: ENERGIA_2 },
  { id: "panel-710", modelo: "panel-bifacial-tipo-n-710w", en: PANELES_B },
  { id: "xtra-710", modelo: "mppt-30a-voc100-xtra3210n", en: ENERGIA_2, ajustes: { perfilBateria: "lifepo4" } },
  { id: "panel-620", modelo: "panel-topcon-bifacial-620w", en: PANELES_A },
  { id: "xtra-620", modelo: "mppt-30a-voc100-xtra3210n", en: ENERGIA_2, ajustes: { perfilBateria: "lifepo4" } },
  { id: "gel-200", modelo: "bateria-gel-opzv-12v-200ah-pg12200", en: { edificio: NODO_ENERGIA } },
  { id: "litio-200-b", modelo: "bateria-lifepo4-12v-200ah-li200a12cv", en: { edificio: NODO_ENERGIA } },
  // Red: regleta, inyectores y routers
  { id: "regleta", modelo: "regleta-6-tomas", en: RED },
  { id: "iny-3000", modelo: "inyector-cambium-epmp3000-56v", en: RED },
  { id: "iny-4625", modelo: "inyector-cambium-force4625-56v", en: RED },
  { id: "iny-pb", modelo: "inyector-powerbeam-m2-24v-0-5a", en: RED },
  { id: "iny-lb", modelo: "inyector-litebeam-m5-24v-0-2a", en: RED },
  { id: "elim-4011", modelo: "eliminador-rb4011-24v-1-5a", en: RED },
  { id: "rb4011", modelo: "mikrotik-rb4011igs-rm", en: RED, nota: "Router principal del nodo" },
  { id: "elim-hex", modelo: "eliminador-hex-s-24v-1-2a", en: RED },
  { id: "rbgpoe", modelo: "mikrotik-rbgpoe", en: RED },
  { id: "hex-nodo", modelo: "mikrotik-hex-s-rb760igs", en: RED, nota: "Router del WiFi del sitio" },
  // Fibra y switch del sitio, con su propia regleta
  { id: "regleta-2", modelo: "regleta-6-tomas", en: RED },
  { id: "iny-rocket", modelo: "inyector-powerbeam-m2-24v-0-5a", en: RED },
  { id: "olt", modelo: "olt-deltastream-8p-ds-p7001-08", en: FIBRA, nota: "OLT GPON del sitio" },
  { id: "odf", modelo: "odf-deslizable-1u-24", en: FIBRA },
  { id: "elim-sw", modelo: "eliminador-cd-generico", en: FIBRA, ajustes: { voltaje: "5", corriente: "1.2" } },
  { id: "ls108g", modelo: "switch-8p-metalico-ls108g", en: FIBRA },
  { id: "olt4", modelo: "olt-deltastream-4p-ds-p7001-04", en: FIBRA, nota: "OLT de la troncal que va a los cierres" },
  { id: "elim-olt1", modelo: "eliminador-cd-generico", en: FIBRA, ajustes: { voltaje: "12", corriente: "1.5" } },
  { id: "olt1", modelo: "olt-deltastream-1p-ds-p7001-01", en: FIBRA, nota: "OLT chica para las dos casas" },
  // Núcleo nuevo: CCR2116 y switch de 16 en el rack de fibra; el gabinete y la torre ya van llenos, así que el
  // balanceador y los inyectores van en un segundo gabinete y los radios nuevos en una segunda torre
  { id: "regleta-3", modelo: "regleta-6-tomas", en: RED_2 },
  { id: "ccr", modelo: "mikrotik-ccr2116-12g-4s", en: FIBRA, nota: "Router de núcleo" },
  { id: "sw16", modelo: "switch-16p-tl-sg1016d", en: FIBRA },
  { id: "elim-ruijie", modelo: "eliminador-cd-generico", en: RED_2, ajustes: { voltaje: "12", corriente: "1.5" } },
  { id: "ruijie", modelo: "ruijie-rg-eg1510xs-sdwan", en: RED_2, nota: "Balanceador de los proveedores" },
  { id: "iny-3000l", modelo: "inyector-poe-fuente-generico", en: RED_2, ajustes: { voltaje: "24", corriente: "1" } },
  { id: "iny-4600c", modelo: "inyector-poe-fuente-generico", en: RED_2, ajustes: { voltaje: "56", corriente: "1" } },
  { id: "iny-liteap", modelo: "inyector-poe-fuente-generico", en: RED_2, ajustes: { voltaje: "24", corriente: "0.5" } },
  { id: "epmp3000l", modelo: "cambium-epmp-3000l", en: TORRE, nota: "AP 2x2 para un sector chico" },
  { id: "sectorial-2", modelo: "antena-sectorial-am-5g19-120", en: TORRE_2, nota: "Sector 2x2 del ePMP 3000L" },
  { id: "force4600c", modelo: "cambium-epmp-force-4600c", en: TORRE_2, nota: "Enlace de 6 GHz con antena plato" },
  { id: "plato", modelo: "antena-plato-25dbi-c060900d021a", en: TORRE_2 },
  { id: "liteap", modelo: "ubiquiti-liteap-ac-120", en: TORRE_2, nota: "AP de 120° para la Casa B" },
  // Módulos: cada enlace BiDi lleva una pareja (uno en cada punta) unida por una sola fibra LC
  { id: "sfp10g-a", modelo: "sfp-plus-bidi-10g-1270-1330", en: { edificio: NODO_RED } },
  { id: "sfp10g-b", modelo: "sfp-plus-bidi-10g-1270-1330", en: { edificio: NODO_RED } },
  { id: "sfp3km-a", modelo: "sfp-bidi-1g-3km", en: { edificio: NODO_RED } },
  { id: "sfp3km-b", modelo: "sfp-bidi-1g-3km", en: { edificio: NODO_RED } },
  { id: "sfp5km-a", modelo: "sfp-bidi-1g-5km", en: { edificio: NODO_RED } },
  { id: "sfp5km-b", modelo: "sfp-bidi-1g-5km", en: { edificio: NODO_RED } },
  { id: "gpon", modelo: "modulo-gpon-c-plus-dspmac", en: { edificio: NODO_RED }, nota: "Módulo de la jaula PON de la OLT chica" },
  // Planta externa: troncal con derivación 5/95, splitter 50/50 y dos cierres; splitter 1x8 hacia las casas
  { id: "fbt", modelo: "splitter-fbt-1x2-5-95-fusion", en: { edificio: NODO_RED } },
  { id: "plc2", modelo: "splitter-plc-1x2-50-50-fusion", en: { edificio: NODO_RED } },
  { id: "cierre16", modelo: "cierre-24f-16scapc-splitter-1x16", en: { edificio: NODO_RED } },
  { id: "cierre8", modelo: "cierre-24f-8scapc-splitter-1x8", en: { edificio: NODO_RED } },
  { id: "plc8", modelo: "splitter-plc-1x8-sc-apc", en: { edificio: NODO_RED } },
  // Casa A: CFE con cargador, batería e inversor de respaldo
  { id: "cfe-a", modelo: "linea-cfe", en: { edificio: CASA_A } },
  { id: "contacto", modelo: "contacto-doble", en: { edificio: CASA_A } },
  { id: "cargador", modelo: "cargador-npb-240-12tb-13-5a", en: { edificio: CASA_A }, ajustes: { curvaCarga: "2-etapas" } },
  { id: "litio", modelo: "bateria-lifepo4-12v-100ah-li10012c", en: { edificio: CASA_A } },
  { id: "inv-300", modelo: "inversor-contactos-12v-300w", en: { edificio: CASA_A } },
  { id: "iny-f130", modelo: "inyector-cambium-force130-24v", en: { edificio: CASA_A } },
  { id: "force130", modelo: "cambium-epmp-force-130", en: { edificio: CASA_A }, nota: "Cliente del ePMP 3000" },
  { id: "elim-tl", modelo: "eliminador-tl-wr840n-9v-0-6a", en: { edificio: CASA_A } },
  { id: "tl-a", modelo: "router-wisp-tl-wr840n", en: { edificio: CASA_A } },
  { id: "elim-onu-a", modelo: "eliminador-cd-generico", en: { edificio: CASA_A }, ajustes: { voltaje: "12", corriente: "1.2" } },
  { id: "onu-a", modelo: "onu-xpon-ac1200-xc220g3", en: { edificio: CASA_A }, nota: "Internet por fibra de la OLT chica" },
  { id: "iny-uap", modelo: "inyector-poe-fuente-generico", en: { edificio: CASA_A }, ajustes: { voltaje: "24", corriente: "0.5" } },
  { id: "uap", modelo: "ubiquiti-uap-ac-lr", en: { edificio: CASA_A }, nota: "WiFi de largo alcance de la casa" },
  // Casa B: CFE con equipos genéricos
  { id: "cfe-b", modelo: "linea-cfe", en: { edificio: CASA_B } },
  { id: "iny-gen", modelo: "inyector-poe-fuente-generico", en: { edificio: CASA_B } },
  { id: "litebeam-2", modelo: "ubiquiti-litebeam-m5-23", en: { edificio: CASA_B } },
  { id: "hex-b", modelo: "mikrotik-hex-s-rb760igs", en: { edificio: CASA_B } },
  { id: "elim-gen", modelo: "eliminador-cd-generico", en: { edificio: CASA_B }, ajustes: { voltaje: "24", corriente: "1.5" } },
  { id: "elim-onu-b", modelo: "eliminador-cd-generico", en: { edificio: CASA_B }, ajustes: { voltaje: "12", corriente: "0.6" } },
  { id: "onu-b", modelo: "onu-gpon-n300-xn020g3", en: { edificio: CASA_B }, nota: "Internet por fibra de la OLT chica" },
  { id: "iny-lbac", modelo: "inyector-poe-fuente-generico", en: { edificio: CASA_B }, ajustes: { voltaje: "24", corriente: "0.5" } },
  { id: "litebeam-ac", modelo: "ubiquiti-litebeam-5ac-gen2", en: { edificio: CASA_B }, nota: "Cliente del LiteAP" },
  { id: "elim-hap", modelo: "eliminador-cd-generico", en: { edificio: CASA_B }, ajustes: { voltaje: "5", corriente: "1.2" } },
  { id: "hap", modelo: "mikrotik-hap-lite-rb941-2nd", en: { edificio: CASA_B } },
];

/** [equipo, puerto, equipo, puerto]. Entre bornes con polaridad se agrega solo el conductor negativo. */
type Cable = [string, string, string, string];
const CABLES: Cable[] = [
  // Sistema solar 1: panel → Tracer → AGM 120 Ah → inversor 450 W → regleta
  ["panel-1", "pv-p", "tracer", "pv-p"],
  ["tracer", "bat-p", "agm-120", "t-p"],
  ["agm-120", "t-p", "inv-450", "dc-p"],
  ["inv-450", "ac", "regleta", "ac-in"],
  ["regleta", "ac-out-1", "iny-3000", "ac-in"],
  ["regleta", "ac-out-2", "iny-4625", "ac-in"],
  ["regleta", "ac-out-3", "iny-pb", "ac-in"],
  ["iny-3000", "poe-out", "epmp3000", "eth0"],
  ["iny-4625", "poe-out", "force4625", "eth0"],
  ["iny-pb", "poe-out", "powerbeam", "eth0"],
  ["iny-lb", "poe-out", "litebeam-1", "eth0"],
  // Sistema solar 2: panel → XTRA → AGM 100 Ah, con línea CD e inversor Ipower
  ["panel-2", "pv-p", "xtra", "pv-p"],
  ["xtra", "bat-p", "agm-100", "t-p"],
  ["agm-100", "t-p", "ipower", "dc-p"],
  ["ipower", "ac", "iny-lb", "ac-in"],
  ["regleta", "ac-out-4", "elim-4011", "ac-in"],
  ["elim-4011", "dc-p", "rb4011", "dc-p"],
  ["xtra", "out-p", "linea-cd", "in-p"],
  // Los convertidores solo tienen bornes y los routers solo jack: se dejan listos para un bus de 24 V y otro de 9 V
  ["linea-cd", "out-2-p", "conv-24", "in-p"],
  ["linea-cd", "out-3-p", "conv-9", "in-p"],
  ["conv-24", "out-p", "bloque", "in-p"],
  ["regleta", "ac-out-5", "elim-hex", "ac-in"],
  ["elim-hex", "dc-p", "rbgpoe", "dc-p"],
  ["rbgpoe", "poe", "hex-nodo", "eth1"],
  // Datos del nodo
  ["rb4011", "eth2", "iny-3000", "lan-in"],
  ["rb4011", "eth3", "iny-4625", "lan-in"],
  ["rb4011", "eth4", "iny-pb", "lan-in"],
  ["rb4011", "eth5", "iny-lb", "lan-in"],
  ["rb4011", "eth6", "rbgpoe", "data"],
  // Fibra, switch y sectorial
  ["regleta", "ac-out-6", "regleta-2", "ac-in"],
  ["regleta-2", "ac-out-1", "olt", "ac1"],
  ["regleta-2", "ac-out-2", "elim-sw", "ac-in"],
  ["regleta-2", "ac-out-3", "iny-rocket", "ac-in"],
  ["elim-sw", "dc-p", "ls108g", "dc-p"],
  ["rb4011", "eth7", "olt", "uplink"],
  ["olt", "pon1", "odf", "p1"],
  ["rb4011", "eth8", "ls108g", "eth1"],
  ["rb4011", "eth9", "iny-rocket", "lan-in"],
  ["iny-rocket", "poe-out", "rocket", "eth0"],
  ["rocket", "rf0", "sectorial", "rf-v"],
  ["rocket", "rf1", "sectorial", "rf-h"],
  // Fibra: uplinks BiDi, OLT chica con su módulo GPON y la planta externa
  ["regleta-2", "ac-out-4", "olt4", "ac1"],
  ["regleta-2", "ac-out-5", "elim-olt1", "ac-in"],
  ["elim-olt1", "dc-p", "olt1", "dc-p"],
  ["rb4011", "sfp1", "sfp10g-a", "sfp"],
  ["sfp10g-a", "fibra", "sfp10g-b", "fibra"],
  ["sfp10g-b", "sfp", "olt", "sfp1"],
  ["hex-nodo", "sfp1", "sfp3km-a", "sfp"],
  ["sfp3km-a", "fibra", "sfp3km-b", "fibra"],
  ["sfp3km-b", "sfp", "olt4", "sfp1"],
  ["hex-b", "sfp1", "sfp5km-a", "sfp"],
  ["sfp5km-a", "fibra", "sfp5km-b", "fibra"],
  ["sfp5km-b", "sfp", "olt1", "sfp1"],
  ["olt4", "pon1", "fbt", "entrada"],
  ["fbt", "out95", "plc2", "entrada"],
  ["plc2", "out1", "cierre16", "t1"],
  ["plc2", "out2", "cierre8", "t1"],
  ["olt1", "pon1", "gpon", "sfp"],
  ["gpon", "fibra", "plc8", "entrada"],
  ["plc8", "out1", "onu-a", "pon"],
  ["plc8", "out2", "onu-b", "pon"],
  // Núcleo nuevo: tercera regleta, CCR2116, switch de 16, balanceador y radios de la torre
  // Sistema solar 3 (litio 200 Ah): panel de 645 W con su protección FV y panel de 150 W; el inversor de 800 W da la regleta 3
  ["panel-645", "pv-p", "proteccion-fv", "pv-p"],
  ["proteccion-fv", "out-p", "xtra-645", "pv-p"],
  ["xtra-645", "bat-p", "litio-200", "t-p"],
  ["panel-520", "pv-p", "xtra-520", "pv-p"],
  ["panel-150", "pv-p", "xtra-150", "pv-p"],
  ["xtra-150", "bat-p", "litio-200", "t-p"],
  ["litio-200", "t-p", "inv-800", "dc-p"],
  ["inv-800", "ac", "regleta-3", "ac-in"],
  // Sistema solar 4 (gel 200 Ah de respaldo): el panel flexible de 520 W
  ["xtra-520", "bat-p", "gel-200", "t-p"],
  // Sistema solar 5 (litio 200 Ah de respaldo): paneles de 710 W y 620 W
  ["panel-710", "pv-p", "xtra-710", "pv-p"],
  ["xtra-710", "bat-p", "litio-200-b", "t-p"],
  ["panel-620", "pv-p", "xtra-620", "pv-p"],
  ["xtra-620", "bat-p", "litio-200-b", "t-p"],
  ["regleta-3", "ac-out-1", "ccr", "ac1"],
  ["regleta-3", "ac-out-2", "sw16", "ac"],
  ["regleta-3", "ac-out-3", "elim-ruijie", "ac-in"],
  ["elim-ruijie", "dc-p", "ruijie", "dc-p"],
  ["regleta-3", "ac-out-4", "iny-3000l", "ac-in"],
  ["regleta-3", "ac-out-5", "iny-4600c", "ac-in"],
  ["regleta-3", "ac-out-6", "iny-liteap", "ac-in"],
  ["ruijie", "lan1", "ccr", "eth1"],
  ["ccr", "eth2", "sw16", "eth1"],
  ["ccr", "eth3", "iny-3000l", "lan-in"],
  ["ccr", "eth4", "iny-4600c", "lan-in"],
  ["ccr", "eth5", "iny-liteap", "lan-in"],
  ["iny-3000l", "poe-out", "epmp3000l", "eth0"],
  ["iny-4600c", "poe-out", "force4600c", "eth0"],
  ["iny-liteap", "poe-out", "liteap", "eth0"],
  ["epmp3000l", "rf-a", "sectorial-2", "rf-v"],
  ["epmp3000l", "rf-b", "sectorial-2", "rf-h"],
  ["force4600c", "rf0", "plato", "rf-1"],
  ["force4600c", "rf1", "plato", "rf-2"],
  // Casa A: CFE → contacto → cargador → litio → inversor → WiFi con respaldo
  ["cfe-a", "ac-out-1", "contacto", "ac-in"],
  ["contacto", "ac-out-1", "cargador", "ac"],
  ["cargador", "out-p", "litio", "t-p"],
  ["litio", "t-p", "inv-300", "dc-p"],
  ["inv-300", "ac-out-1", "elim-tl", "ac-in"],
  ["elim-tl", "dc-p", "tl-a", "dc-p"],
  ["contacto", "ac-out-2", "iny-f130", "ac-in"],
  ["iny-f130", "poe-out", "force130", "eth0"],
  ["tl-a", "wan", "iny-f130", "lan-in"],
  // Casa B
  ["cfe-b", "ac-out-1", "iny-gen", "ac-in"],
  ["cfe-b", "ac-out-2", "elim-gen", "ac-in"],
  ["iny-gen", "poe-out", "litebeam-2", "eth0"],
  ["elim-gen", "dc-p", "hex-b", "dc-p"],
  ["hex-b", "eth1", "iny-gen", "lan-in"],
  ["cfe-a", "ac-out-2", "elim-onu-a", "ac-in"],
  ["elim-onu-a", "dc-p", "onu-a", "dc-p"],
  ["cfe-b", "ac-out-3", "elim-onu-b", "ac-in"],
  ["elim-onu-b", "dc-p", "onu-b", "dc-p"],
  ["cfe-a", "ac-out-3", "iny-uap", "ac-in"],
  ["iny-uap", "poe-out", "uap", "eth0"],
  ["tl-a", "lan1", "iny-uap", "lan-in"],
  ["cfe-b", "ac-out-4", "iny-lbac", "ac-in"],
  ["iny-lbac", "poe-out", "litebeam-ac", "eth0"],
  ["cfe-b", "ac-out-5", "elim-hap", "ac-in"],
  ["elim-hap", "dc-p", "hap", "dc-p"],
  ["hap", "eth1", "iny-lbac", "lan-in"],
];

const negativo = (puerto: string) => puerto.replace(/-p$/, "-n");
const MEDIOS = { cd: "CD", ca: "CA", utp: "UTP", fibra: "Fibra", rf: "RF" } as const;
const id = (tipo: string, clave: string) => `ejemplo-${tipo}-${clave}`;

export interface TopologiaEjemplo {
  diagram: TopologyDiagram;
  buildings: Record<string, Building>;
  containers: Record<string, Container>;
  devices: Record<string, DeviceInstance>;
  connections: Record<string, Connection>;
}

/** Arma el ejemplo con las fichas del catálogo. Si un modelo o puerto ya no existe, se omite. */
export function armarEjemplo(fichas: Record<string, FichaModelo>, cableTypes: CatalogEntry[]): { datos: TopologiaEjemplo; cableTypes: CatalogEntry[] } {
  const tipos = [...cableTypes];
  const tipoCable = (etiqueta: string) => {
    const hallado = tipos.find(t => t.label.toLowerCase() === etiqueta.toLowerCase());
    if (hallado) return hallado.id;
    const nuevo = { id: `cable_${etiqueta.toLowerCase()}`, label: etiqueta };
    tipos.push(nuevo);
    return nuevo.id;
  };

  const buildings = Object.fromEntries(EDIFICIOS.map(e => [id("edificio", e.id),
    { id: id("edificio", e.id), name: e.nombre, indications: e.indicaciones, x: e.x, y: e.y }]));
  const containers = Object.fromEntries(CONTENEDORES.map(c => [id("contenedor", c.id),
    { id: id("contenedor", c.id), buildingId: id("edificio", c.edificio), name: c.nombre, typeId: c.tipo, photos: [], x: 0, y: 0 }]));
  const devices: Record<string, DeviceInstance> = {};
  for (const e of EQUIPOS) {
    if (!fichas[e.modelo]) continue;
    devices[id("equipo", e.id)] = {
      id: id("equipo", e.id), modelId: e.modelo, ...(e.ajustes ? { ajustes: e.ajustes } : {}),
      ...(e.en.contenedor ? { containerId: id("contenedor", e.en.contenedor) } : { buildingId: id("edificio", e.en.edificio) }),
      ...(e.nota ? { notes: e.nota } : {}),
      photos: [], status: "operativo", config: [], x: 0, y: 0,
    };
  }

  const connections: Record<string, Connection> = {};
  const puerto = (equipo: string, clave: string) => fichas[devices[id("equipo", equipo)]?.modelId]?.puertos.find(p => p.id === clave);
  const agregar = (a: string, pa: string, b: string, pb: string) => {
    const p1 = puerto(a, pa), p2 = puerto(b, pb);
    if (!p1 || !p2) return;
    const medio = medioCable(p1, p2);
    const clave = id("cable", `${a}.${pa}-${b}.${pb}`);
    connections[clave] = { id: clave, cableTypeId: tipoCable(MEDIOS[medio]), color: colorMedio(medio, p1.polaridad ?? p2.polaridad),
      sourceDeviceId: id("equipo", a), sourcePort: pa, targetDeviceId: id("equipo", b), targetPort: pb };
  };
  for (const [a, pa, b, pb] of CABLES) {
    agregar(a, pa, b, pb);
    if (puerto(a, pa)?.polaridad === "+") agregar(a, negativo(pa), b, negativo(pb));
  }

  return {
    datos: { diagram: { id: "ejemplo", name: "Ejemplo: nodo solar y dos casas", operativeStatus: "operativo" },
      buildings, containers, devices, connections },
    cableTypes: tipos,
  };
}
