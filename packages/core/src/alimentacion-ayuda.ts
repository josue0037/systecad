import type { FichaModelo } from './ficha';

export interface AyudaAlimentacion { titulo: string; pasos: string[]; advertencia?: string }
const valor = (ficha: FichaModelo, ajustes: Record<string, string>, id: string) =>
  ajustes[id] ?? ficha.ajustes?.find(item => item.id === id)?.defecto;
const voltaje = (v: FichaModelo['puertos'][number]['v']) =>
  typeof v === 'number' ? `${v} V` : Array.isArray(v) ? `${v.join('–')} V` : undefined;

export function describirAlimentacion(ficha: FichaModelo, ajustes: Record<string, string> = {}): AyudaAlimentacion {
  const salidas = ficha.puertos.filter(p => p.sentido === 'salida');
  const dc = salidas.find(p => p.polaridad === '+');
  const poe = salidas.find(p => p.tipo === 'poe-out');
  switch (ficha.rol) {
    case 'linea-ca': return { titulo: 'Cómo se alimenta',
      pasos: [`Esta línea representa la red CFE a ${valor(ficha, ajustes, 'voltaje')} V de corriente alterna.`,
        'Conecta una salida CA a un contacto, regleta o equipo con entrada CA.'],
      advertencia: 'No conectes la red CA directamente a bornes de CD ni a la salida de un inversor.' };
    case 'linea-cd': return { titulo: 'Cómo se alimenta',
      pasos: [`Esta línea representa ${valor(ficha, ajustes, 'origen')} a ${valor(ficha, ajustes, 'voltaje')} V de corriente directa.`,
        'Conecta los dos polos de cada circuito al distribuidor o al convertidor compatible.'],
      advertencia: 'Conecta positivo con positivo y negativo con negativo; una sola línea deja el circuito abierto.' };
    case 'toma': return { titulo: 'Cómo se alimenta',
      pasos: [dc ? 'Recibe CD por los bornes de entrada y la reparte a circuitos protegidos.'
        : 'Recibe CA por la entrada y la reparte entre sus tomas.',
      'Cada salida física admite un cable; comprueba el voltaje de la fuente antes de conectar cargas.'] };
    case 'eliminador': return { titulo: 'Cómo se alimenta',
      pasos: [`Recibe corriente alterna por AC in y entrega ${valor(ficha, ajustes, 'voltaje') ?? voltaje(dc?.v) ?? 'CD'} por el conector DC.`,
        ...[dc?.ajusteImax ? valor(ficha, ajustes, dc.ajusteImax) : dc?.imax].filter((n): n is string | number => n !== undefined)
          .map(n => `Corriente máxima de salida: ${n} A.`),
        'Conecta ambos polos del jack a la entrada de alimentación del equipo.'],
      advertencia: 'Verifica voltaje, corriente, tamaño del jack y polaridad antes de energizar.' };
    case 'inyector-fuente': return { titulo: 'Cómo se alimenta',
      pasos: [`Recibe CA por AC in y entrega ${valor(ficha, ajustes, 'voltaje') ?? voltaje(poe?.v) ?? 'PoE'} por PoE out.`,
        'La entrada LAN lleva datos; la salida PoE lleva datos y alimentación al radio.'],
      advertencia: 'No conectes PoE pasivo a un puerto que no lo acepte.' };
    case 'convertidor-cd': return { titulo: 'Cómo se alimenta',
      pasos: [`Recibe ${voltaje(ficha.puertos.find(p => p.id === 'in-p')?.v) ?? 'CD'} y entrega ${voltaje(dc?.v) ?? 'CD'}.`,
        'Conecta positivo y negativo de entrada; después positivo y negativo de salida.'],
      advertencia: 'Confirma que la fuente cubra la corriente requerida por la carga.' };
    default: {
      const entradas = ficha.puertos.filter(p => p.sentido === 'entrada' &&
        ['carga-cd', 'bateria', 'ac', 'poe-in'].includes(p.tipo));
      if (!entradas.length) return { titulo: 'Cómo se alimenta', pasos: ['Este modelo no declara una entrada de alimentación en su ficha.'] };
      const formas = [...new Set(entradas.map(p => p.tipo === 'poe-in' ? `PoE ${voltaje(p.v) ?? ''}`
        : p.tipo === 'ac' ? `CA ${voltaje(p.v) ?? ''}` : `DC ${voltaje(p.v) ?? ''}`))];
      return { titulo: 'Cómo se alimenta', pasos: [`Admite entrada ${formas.join(' o ')}.`,
        'Usa una fuente compatible y comprueba el circuito completo antes de energizar.'] };
    }
  }
}
