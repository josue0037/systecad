// App nativa: las fotos del catálogo van dentro del APK (no hay sitio web del que
// pedirlas, y en campo puede no haber internet). Las rutas son las mismas que usa
// catalogo-beta.json. Si agregas una foto a public/catalogo-beta/fotos, agrégala aquí;
// la prueba fotos-nativas.test.ts avisa si falta alguna.
import type { ImageSourcePropType } from "react-native";
import { BASE_BETA, tokenApp } from "./sesionApp";
import { archivoLocal } from "./fotosLocales";

export const FOTOS_EMPAQUETADAS: Record<string, number> = {
  "/catalogo-beta/fotos/antena-plato-25dbi-c060900d021a.webp": require("../../public/catalogo-beta/fotos/antena-plato-25dbi-c060900d021a.webp"),
  "/catalogo-beta/fotos/antena-sectorial-am-5g19-120.webp": require("../../public/catalogo-beta/fotos/antena-sectorial-am-5g19-120.webp"),
  "/catalogo-beta/fotos/bateria-agm-12v-100ah-pl100d12v2.webp": require("../../public/catalogo-beta/fotos/bateria-agm-12v-100ah-pl100d12v2.webp"),
  "/catalogo-beta/fotos/bateria-agm-12v-120ah-pl120d12v2.webp": require("../../public/catalogo-beta/fotos/bateria-agm-12v-120ah-pl120d12v2.webp"),
  "/catalogo-beta/fotos/bateria-gel-opzv-12v-200ah-pg12200.webp": require("../../public/catalogo-beta/fotos/bateria-gel-opzv-12v-200ah-pg12200.webp"),
  "/catalogo-beta/fotos/bateria-lifepo4-12v-100ah-li10012c.webp": require("../../public/catalogo-beta/fotos/bateria-lifepo4-12v-100ah-li10012c.webp"),
  "/catalogo-beta/fotos/bateria-lifepo4-12v-200ah-li200a12cv.webp": require("../../public/catalogo-beta/fotos/bateria-lifepo4-12v-200ah-li200a12cv.webp"),
  "/catalogo-beta/fotos/cambium-epmp-3000.webp": require("../../public/catalogo-beta/fotos/cambium-epmp-3000.webp"),
  "/catalogo-beta/fotos/cambium-epmp-3000l.webp": require("../../public/catalogo-beta/fotos/cambium-epmp-3000l.webp"),
  "/catalogo-beta/fotos/cambium-epmp-force-130.webp": require("../../public/catalogo-beta/fotos/cambium-epmp-force-130.webp"),
  "/catalogo-beta/fotos/cambium-epmp-force-4600c.webp": require("../../public/catalogo-beta/fotos/cambium-epmp-force-4600c.webp"),
  "/catalogo-beta/fotos/cambium-epmp-force-4625.webp": require("../../public/catalogo-beta/fotos/cambium-epmp-force-4625.webp"),
  "/catalogo-beta/fotos/cargador-npb-240-12tb-13-5a.webp": require("../../public/catalogo-beta/fotos/cargador-npb-240-12tb-13-5a.webp"),
  "/catalogo-beta/fotos/centro-carga-cd-800v-supresor-pl16acd.webp": require("../../public/catalogo-beta/fotos/centro-carga-cd-800v-supresor-pl16acd.webp"),
  "/catalogo-beta/fotos/cierre-24f-16scapc-splitter-1x16.webp": require("../../public/catalogo-beta/fotos/cierre-24f-16scapc-splitter-1x16.webp"),
  "/catalogo-beta/fotos/cierre-24f-8scapc-splitter-1x8.webp": require("../../public/catalogo-beta/fotos/cierre-24f-8scapc-splitter-1x8.webp"),
  "/catalogo-beta/fotos/inversor-ipower-280w-ip35011.webp": require("../../public/catalogo-beta/fotos/inversor-ipower-280w-ip35011.webp"),
  "/catalogo-beta/fotos/inversor-ipower-800w-ip100011.webp": require("../../public/catalogo-beta/fotos/inversor-ipower-800w-ip100011.webp"),
  "/catalogo-beta/fotos/inversor-onda-pura-450w-nts450.webp": require("../../public/catalogo-beta/fotos/inversor-onda-pura-450w-nts450.webp"),
  "/catalogo-beta/fotos/mikrotik-ccr2116-12g-4s.webp": require("../../public/catalogo-beta/fotos/mikrotik-ccr2116-12g-4s.webp"),
  "/catalogo-beta/fotos/mikrotik-hap-lite-rb941-2nd.webp": require("../../public/catalogo-beta/fotos/mikrotik-hap-lite-rb941-2nd.webp"),
  "/catalogo-beta/fotos/mikrotik-hex-s-rb760igs.webp": require("../../public/catalogo-beta/fotos/mikrotik-hex-s-rb760igs.webp"),
  "/catalogo-beta/fotos/mikrotik-rb4011igs-rm.webp": require("../../public/catalogo-beta/fotos/mikrotik-rb4011igs-rm.webp"),
  "/catalogo-beta/fotos/mikrotik-rbgpoe.webp": require("../../public/catalogo-beta/fotos/mikrotik-rbgpoe.webp"),
  "/catalogo-beta/fotos/modulo-gpon-c-plus-dspmac.webp": require("../../public/catalogo-beta/fotos/modulo-gpon-c-plus-dspmac.webp"),
  "/catalogo-beta/fotos/mppt-30a-voc100-xtra3210n.webp": require("../../public/catalogo-beta/fotos/mppt-30a-voc100-xtra3210n.webp"),
  "/catalogo-beta/fotos/mppt-40a-voc100-xtra4210n.webp": require("../../public/catalogo-beta/fotos/mppt-40a-voc100-xtra4210n.webp"),
  "/catalogo-beta/fotos/mppt-80a-voc200-tracer8420an.webp": require("../../public/catalogo-beta/fotos/mppt-80a-voc200-tracer8420an.webp"),
  "/catalogo-beta/fotos/odf-deslizable-1u-24.webp": require("../../public/catalogo-beta/fotos/odf-deslizable-1u-24.webp"),
  "/catalogo-beta/fotos/olt-deltastream-1p-ds-p7001-01.webp": require("../../public/catalogo-beta/fotos/olt-deltastream-1p-ds-p7001-01.webp"),
  "/catalogo-beta/fotos/olt-deltastream-4p-ds-p7001-04.webp": require("../../public/catalogo-beta/fotos/olt-deltastream-4p-ds-p7001-04.webp"),
  "/catalogo-beta/fotos/olt-deltastream-8p-ds-p7001-08.webp": require("../../public/catalogo-beta/fotos/olt-deltastream-8p-ds-p7001-08.webp"),
  "/catalogo-beta/fotos/onu-gpon-n300-xn020g3.webp": require("../../public/catalogo-beta/fotos/onu-gpon-n300-xn020g3.webp"),
  "/catalogo-beta/fotos/onu-xpon-ac1200-xc220g3.webp": require("../../public/catalogo-beta/fotos/onu-xpon-ac1200-xc220g3.webp"),
  "/catalogo-beta/fotos/panel-bifacial-tipo-n-710w.webp": require("../../public/catalogo-beta/fotos/panel-bifacial-tipo-n-710w.webp"),
  "/catalogo-beta/fotos/panel-epcom-150w-epl15012.webp": require("../../public/catalogo-beta/fotos/panel-epcom-150w-epl15012.webp"),
  "/catalogo-beta/fotos/panel-flexible-520w-epl52072m10.webp": require("../../public/catalogo-beta/fotos/panel-flexible-520w-epl52072m10.webp"),
  "/catalogo-beta/fotos/panel-longi-hi-mo-x10-540w.webp": require("../../public/catalogo-beta/fotos/panel-longi-hi-mo-x10-540w.webp"),
  "/catalogo-beta/fotos/panel-longi-hi-mo-x10-645w-bifacial.webp": require("../../public/catalogo-beta/fotos/panel-longi-hi-mo-x10-645w-bifacial.webp"),
  "/catalogo-beta/fotos/panel-topcon-bifacial-620w.webp": require("../../public/catalogo-beta/fotos/panel-topcon-bifacial-620w.webp"),
  "/catalogo-beta/fotos/router-wisp-tl-wr840n.webp": require("../../public/catalogo-beta/fotos/router-wisp-tl-wr840n.webp"),
  "/catalogo-beta/fotos/ruijie-rg-eg1510xs-sdwan.webp": require("../../public/catalogo-beta/fotos/ruijie-rg-eg1510xs-sdwan.webp"),
  "/catalogo-beta/fotos/sfp-bidi-1g-3km.webp": require("../../public/catalogo-beta/fotos/sfp-bidi-1g-3km.webp"),
  "/catalogo-beta/fotos/sfp-bidi-1g-5km.webp": require("../../public/catalogo-beta/fotos/sfp-bidi-1g-5km.webp"),
  "/catalogo-beta/fotos/sfp-plus-bidi-10g-1270-1330.webp": require("../../public/catalogo-beta/fotos/sfp-plus-bidi-10g-1270-1330.webp"),
  "/catalogo-beta/fotos/splitter-fbt-1x2-5-95-fusion.webp": require("../../public/catalogo-beta/fotos/splitter-fbt-1x2-5-95-fusion.webp"),
  "/catalogo-beta/fotos/splitter-plc-1x2-50-50-fusion.webp": require("../../public/catalogo-beta/fotos/splitter-plc-1x2-50-50-fusion.webp"),
  "/catalogo-beta/fotos/splitter-plc-1x8-sc-apc.webp": require("../../public/catalogo-beta/fotos/splitter-plc-1x8-sc-apc.webp"),
  "/catalogo-beta/fotos/switch-16p-tl-sg1016d.webp": require("../../public/catalogo-beta/fotos/switch-16p-tl-sg1016d.webp"),
  "/catalogo-beta/fotos/switch-8p-metalico-ls108g.webp": require("../../public/catalogo-beta/fotos/switch-8p-metalico-ls108g.webp"),
  "/catalogo-beta/fotos/ubiquiti-liteap-ac-120.webp": require("../../public/catalogo-beta/fotos/ubiquiti-liteap-ac-120.webp"),
  "/catalogo-beta/fotos/ubiquiti-litebeam-5ac-gen2.webp": require("../../public/catalogo-beta/fotos/ubiquiti-litebeam-5ac-gen2.webp"),
  "/catalogo-beta/fotos/ubiquiti-litebeam-m5-23.webp": require("../../public/catalogo-beta/fotos/ubiquiti-litebeam-m5-23.webp"),
  "/catalogo-beta/fotos/ubiquiti-powerbeam-m2-400.webp": require("../../public/catalogo-beta/fotos/ubiquiti-powerbeam-m2-400.webp"),
  "/catalogo-beta/fotos/ubiquiti-rocket-5ac-lite.webp": require("../../public/catalogo-beta/fotos/ubiquiti-rocket-5ac-lite.webp"),
  "/catalogo-beta/fotos/ubiquiti-uap-ac-lr.webp": require("../../public/catalogo-beta/fotos/ubiquiti-uap-ac-lr.webp"),
};

export function fuenteImagen(uri: string): ImageSourcePropType {
  const empaquetada = FOTOS_EMPAQUETADAS[uri];
  if (empaquetada !== undefined) return empaquetada;
  // fotos guardadas en el servidor (lienzo de Práctica): se piden al sitio de la beta con la sesión de la app
  if (uri.startsWith("/api/")) {
    // ya descargada (Mis nodos baja las fotos de los nodos compartidos): se ve sin internet
    const local = archivoLocal(uri);
    if (local) return { uri: local };
    const t = tokenApp();
    return { uri: `${BASE_BETA}${uri}`, headers: t ? { authorization: `Bearer ${t}` } : undefined };
  }
  return { uri };
}
