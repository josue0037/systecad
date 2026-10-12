import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from './ficha';
import { FICHA_TRACER4210AN } from './__fixtures__/ficha-tracer4210an';

const slugs = [
  'linea-cfe', 'linea-cd-bateria-solar', 'contacto-doble', 'regleta-6-tomas',
  'bloque-distribucion-cd-6', 'eliminador-cd-generico', 'inyector-poe-fuente-generico',
  'convertidor-cd-12-24', 'convertidor-cd-12-9',
  'eliminador-hex-s-24v-1-2a', 'eliminador-rb4011-24v-1-5a',
  'eliminador-tl-wr840n-9v-0-6a', 'inyector-litebeam-m5-24v-0-2a',
  'inyector-powerbeam-m2-24v-0-5a', 'inyector-cambium-force130-24v',
  'inyector-cambium-epmp3000-56v', 'inyector-cambium-force4625-56v', 'inversor-contactos-12v-300w',
];

test('acepta roles eléctricos y ajustes numéricos de salidas', () => {
  const ficha = { ...FICHA_TRACER4210AN, rol: 'linea-ca', vista: 'linea-ca',
    ajustes: [{ id: 'voltaje', nombre: 'Voltaje', defecto: '127', opciones: [
      { valor: '127', etiqueta: '127 V' }, { valor: '220', etiqueta: '220 V' },
    ] }],
    puertos: [{ id: 'ac-out', nombre: 'Salida CA', tipo: 'ac', sentido: 'salida',
      conector: { familia: 'AC' }, ajusteV: 'voltaje' }],
    estados: [{ si: { magnitud: 'voltajeCA', op: '>=', valor: 127 }, entonces: { pantalla: '{voltajeCA} V' } }],
  };
  expect(FichaModeloSchema.safeParse(ficha).success).toBe(true);
  expect(FichaModeloSchema.safeParse({ ...ficha, puertos: [{ ...ficha.puertos[0], ajusteV: 'ausente' }] }).success).toBe(false);
});

test.each(slugs)('ficha de alimentación con fuente verificable: %s', slug => {
  const file = resolve(__dirname, '../../db/catalogo/fichas', `${slug}.json`);
  const parsed = FichaModeloSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  expect(parsed.id).toBe(slug);
  expect(parsed.fidelidad.fuente).toMatch(/^https:\/\/|^D:\\/);
  expect(parsed.puertos.length).toBeGreaterThan(0);
});

test('líneas y eliminador genérico ofrecen voltaje mediante ajustes de instancia', () => {
  const dir = resolve(__dirname, '../../db/catalogo/fichas');
  const read = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
  const cfe = read('linea-cfe');
  const cd = read('linea-cd-bateria-solar');
  const eliminador = read('eliminador-cd-generico');
  expect(cfe.ajustes?.find(a => a.id === 'voltaje')?.opciones.map(o => o.valor)).toEqual(['127', '220']);
  expect(cd.ajustes?.find(a => a.id === 'voltaje')?.opciones.map(o => o.valor)).toEqual(['12', '24', '48']);
  expect(eliminador.ajustes?.map(a => a.id)).toEqual(expect.arrayContaining(['voltaje', 'corriente', 'medida']));
});
