import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const destino = resolve(import.meta.dirname, '../catalogo/fichas');
const ac = { familia: 'AC' };
const dc = { familia: 'DC-JACK' };
const borne = { familia: 'TERMINAL' };
const rj45 = { familia: 'RJ45' };
const ajuste = (id, nombre, valores) => ({ id, nombre, defecto: String(valores[0]),
  opciones: valores.map(valor => ({ valor: String(valor), etiqueta: `${valor}${id === 'corriente' ? ' A' : id === 'medida' || id === 'origen' ? '' : ' V'}` })) });
const puerto = (id, nombre, tipo, sentido, conector, extra = {}) => ({ id, nombre, tipo, sentido, conector, ...extra });
const par = (prefijo, sentido, conector, v, imax, ajusteV, ajusteImax) => ['p', 'n'].map(signo =>
  puerto(`${prefijo}-${signo}`, `${prefijo.toUpperCase()} ${signo === 'p' ? '+' : '−'}`, 'carga-cd', sentido,
    conector, { polaridad: signo === 'p' ? '+' : '-', ...(v ? { v } : {}), ...(imax ? { imax } : {}),
      ...(ajusteV ? { ajusteV } : {}), ...(ajusteImax ? { ajusteImax } : {}) }));
const fuente = (id, modelo, marca, sigla, vista, rol, url, puertos, ajustes, potenciaW) => ({
  id, modelo, marca, sigla, vista, rol, ...(potenciaW ? { potenciaW } : {}),
  fidelidad: { fuente: url, fecha: '2026-10-08' },
  frente: { pantalla: false, leds: [], botones: [] }, puertos, estados: [], ...(ajustes ? { ajustes } : {}),
});
// Rango [mínimo, máximo]: las fuentes son universales (100–240 V) y aceptan los 110–120 V de un inversor.
const CA_UNIVERSAL = [100, 240];
const CA_TOMA_127 = [100, 127];
const entradaAc = (imax, voltajes = CA_UNIVERSAL) => puerto('ac-in', 'Entrada CA', 'ac', 'entrada', ac,
  { v: voltajes, ...(imax ? { imax } : {}) });
const salidaAc = (numero, imax, voltajes = CA_UNIVERSAL) => puerto(`ac-out-${numero}`, `Toma CA ${numero}`, 'ac', 'salida', ac,
  { v: voltajes, ...(imax ? { imax } : {}) });
const salidaPoe = (v, modo, imax) => puerto('poe-out', 'Salida PoE', 'poe-out', 'salida', rj45,
  { v, poe: modo, ...(imax ? { imax } : {}) });
const entradaLan = () => puerto('lan-in', 'Entrada LAN', 'datos', 'entrada', rj45);
const fichas = [];
const add = (...args) => fichas.push(fuente(...args));

add('linea-cfe', 'Línea de red CFE 127/220 Vca', 'CFE', 'CFE', 'linea-ca', 'linea-ca',
  'https://sisproter.cfe.mx/sisprotergob/documentos/proasol.pdf',
  Array.from({ length: 6 }, (_, i) => puerto(`ac-out-${i + 1}`, `Salida CA ${i + 1}`, 'ac', 'salida', ac, { ajusteV: 'voltaje' })),
  [ajuste('voltaje', 'Voltaje de línea', [127, 220])]);
// Reparte lo que recibe de la batería o de la salida LOAD del controlador; no es una fuente.
add('linea-cd-bateria-solar', 'Línea CD: barra de distribución con fusibles', 'Phoenix Contact', 'CD', 'linea-cd', 'linea-cd',
  'https://www.phoenixcontact.com/en-pc/products/fuse-modular-terminal-block-pt-6-fsi-c-led-48-3212175',
  [...par('in', 'entrada', borne, [12, 48]),
    ...Array.from({ length: 6 }, (_, i) => par(`out-${i + 1}`, 'salida', borne)).flat()]);
add('contacto-doble', 'Contacto doble CA 127 V', 'VOLTECK', '2 CA', 'toma', 'toma',
  'https://www.truper.com/ficha_tecnica/Contacto-duplex-2-polos-3-hilos-Standard-blanco-Volteck.html',
  [entradaAc(15, CA_TOMA_127), ...[1, 2].map(n => salidaAc(n, 15, CA_TOMA_127))]);
add('regleta-6-tomas', 'Regleta de seis tomas CA 127 V', 'VOLTECK', '6 CA', 'toma', 'toma',
  'https://www.truper.com/ficha_tecnica/Multicontacto-aterrizado-ovalado-6-entradas-Volteck-9048.html',
  [entradaAc(15, CA_TOMA_127), ...[1, 2, 3, 4, 5, 6].map(n => salidaAc(n, 15, CA_TOMA_127))]);
add('inversor-contactos-12v-300w', 'Inversor solar 12 V con dos contactos CA 120 V (300 W)', 'Samlex', 'CD→CA', 'toma', 'inversor',
  'https://samlexamerica.com/products/300-watt-pure-sine-wave-inverter-pst-300-12/',
  [...['p', 'n'].map(signo => puerto(`dc-${signo}`, `Entrada CD ${signo === 'p' ? '+' : '−'}`, 'bateria', 'entrada', borne,
    { polaridad: signo === 'p' ? '+' : '-', v: [10.5, 16.5], vmax: 16.5, imax: 40,
      nota: 'Entrada de 12 V CD; máximo 16.5 V según el manual de Samlex. El mínimo de 10.5 V viene de la hoja de un distribuidor: confirmar en el manual.' })),
  ...[1, 2].map(n => puerto(`ac-out-${n}`, `Contacto CA ${n}`, 'ac', 'salida', ac,
    { v: 120, imax: 2.5, nota: '120 V CA, 60 Hz, onda senoidal pura; 300 W continuos entre los dos contactos (Samlex PST-300-12).' }))],
  undefined, 300);
add('bloque-distribucion-cd-6', 'Bloque de distribución CD de seis circuitos', 'Blue Sea Systems', '6 CD', 'toma', 'toma',
  'https://www.bluesea.com/products/5025', [...par('in', 'entrada', borne, [12, 24], 100),
    ...Array.from({ length: 6 }, (_, i) => par(`out-${i + 1}`, 'salida', borne, [12, 24], 30)).flat()]);
add('eliminador-cd-generico', 'Eliminador CA a CD ajustable', 'Genérico', 'AC→CD', 'eliminador', 'eliminador',
  'https://www.meanwell.com/productPdf.aspx?i=675', [entradaAc(), ...par('dc', 'salida', dc, undefined, undefined, 'voltaje', 'corriente')],
  [ajuste('voltaje', 'Voltaje de salida', [9, 12, 24, 48, 56]), ajuste('corriente', 'Corriente máxima', [0.2, 0.5, 0.6, 1.2, 1.5, 2, 3]),
    ajuste('medida', 'Conector de salida', ['5.5×2.1 mm', '5.5×2.5 mm', 'otro'])]);
add('inyector-poe-fuente-generico', 'Inyector PoE con fuente CA', 'Genérico', 'AC→PoE', 'inyector-fuente', 'inyector-fuente',
  'https://www.tp-link.com/us/business-networking/accessory/tl-poe4824g/',
  [entradaAc(), entradaLan(), salidaPoe(undefined, 'pasivo', undefined)],
  [ajuste('voltaje', 'Voltaje PoE', [24, 48, 56]), ajuste('corriente', 'Corriente máxima', [0.2, 0.5, 1, 1.5])]);
add('convertidor-cd-12-24', 'Convertidor CD 12 a 24 V', 'MEAN WELL', '12→24', 'convertidor-cd', 'convertidor-cd',
  'https://www.meanwell.com/Upload/PDF/sd-25/sd-25-spec.pdf', [...par('in', 'entrada', borne, 12), ...par('out', 'salida', borne, 24, 1.1)], undefined, 25);
add('convertidor-cd-12-9', 'Convertidor CD 12 a 9 V', 'Pololu', '12→9', 'convertidor-cd', 'convertidor-cd',
  'https://www.pololu.com/product/2861', [...par('in', 'entrada', borne, 12), ...par('out', 'salida', borne, 9, 2.3)]);

const eliminadores = [
  ['eliminador-hex-s-24v-1-2a', 'hEX S (RB760iGS)', 'MikroTik', 24, 1.2, 'https://mikrotik.com/product/hex_s'],
  ['eliminador-rb4011-24v-1-5a', 'RB4011iGS+RM', 'MikroTik', 24, 1.5, 'https://mikrotik.com/product/saw36_240_1500_power_supply'],
  ['eliminador-tl-wr840n-9v-0-6a', 'TL-WR840N v6', 'TP-Link', 9, 0.6, 'https://www.tp-link.com/br/service-provider/wifi-router/tl-wr840n-w/v6/'],
];
for (const [id, equipo, marca, v, imax, url] of eliminadores) {
  add(id, `Eliminador ${equipo} ${v} V ${imax} A`, marca, `${v} V`, 'eliminador', 'eliminador', url,
    [entradaAc(), ...par('dc', 'salida', dc, v, imax)], undefined, v * imax);
}
const inyectores = [
  ['inyector-litebeam-m5-24v-0-2a', 'LiteBeam M5-23', 'Ubiquiti', 24, 0.2, 'https://store.ui.com/us/en/category/all-wireless/products/lbe-m5-23'],
  ['inyector-powerbeam-m2-24v-0-5a', 'PowerBeam M2-400', 'Ubiquiti', 24, 0.5, 'https://store.ui.com/us/en/products/pbe-m2-400'],
  ['inyector-cambium-force130-24v', 'Force 130', 'Cambium', 24, undefined, 'https://brandcentral.cambiumnetworks.com/asset/9079ec36-87c3-49b9-9a76-eeaf0f1884f7/Cambium_Networks_data_sheet_ePMP_Force_L-Series.pdf', 8],
  ['inyector-cambium-epmp3000-56v', 'ePMP 3000', 'Cambium', 56, undefined, 'https://www.cambiumnetworks.com/accessories/', 30],
  ['inyector-cambium-force4625-56v', 'Force 4625', 'Cambium', 56, undefined, 'https://www.cambiumnetworks.com/resource/force-4625-quick-start-guide/', 15],
];
for (const [id, equipo, marca, v, imax, url, potenciaW] of inyectores) {
  add(id, `Inyector ${equipo} ${v} V`, marca, `${v} PoE`, 'inyector-fuente', 'inyector-fuente', url,
    [entradaAc(), entradaLan(), salidaPoe(v, `pasivo-${v}`, imax)], undefined, potenciaW ?? (imax ? v * imax : undefined));
}
for (const ficha of fichas) writeFileSync(resolve(destino, `${ficha.id}.json`), `${JSON.stringify(ficha, null, 2)}\n`);
console.log(`Generadas ${fichas.length} fichas`);
