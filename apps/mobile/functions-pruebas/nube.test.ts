// Respaldo en la nube de Mis nodos: claves, carpeta del técnico, almacén R2 y errores HTTP.
// node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NoEncontrado, NodoBorrado, TopeNodos, VersionDistinta,
  carpetaDe, claveNodo, claveTumba, crearAlmacenNubeMemoria, crearAlmacenNubeR2,
  type NodoEntrante,
} from '../functions/_lib/almacenNube.ts';
import { leerNodo, validarId } from '../functions/_lib/nodosEntrada.ts';
import { atender } from '../functions/_lib/http.ts';
import { EntradaInvalida } from '../functions/_lib/entrada.ts';
import { COOKIE, firmarSesion } from '../functions/_lib/sesion.ts';
import { onRequestGet as listarNodos } from '../functions/api/nodos/index.ts';
import { onRequestGet as traerNodo, onRequestPut as subirNodo, onRequestDelete as borrarNodo } from '../functions/api/nodos/[id].ts';

const carpeta = '9f2c'.padEnd(64, 'e');
const otro = '51ab'.padEnd(64, 'a');

function entrada(nombre = 'Torre Norte', actualizado = '2026-11-19T10:42:00.000Z'): NodoEntrante {
  return {
    datos: JSON.stringify({ formato: 1, datos: { diagram: { name: nombre, updatedAt: actualizado } } }),
    meta: { nombre, equipos: 2, conexiones: 1, actualizado, formato: 1, app: '0.18.0' },
  };
}

function cuboFalso() {
  type Objeto = { datos: string; meta: Record<string, string>; etag: string };
  const objetos = new Map<string, Objeto>();
  const puestos: Array<{ clave: string; opciones: Record<string, any> }> = [];
  let serie = 0;

  const respuesta = (o: Objeto) => {
    const r = new Response(o.datos);
    Object.defineProperty(r, 'httpEtag', { value: o.etag });
    Object.defineProperty(r, 'customMetadata', { value: o.meta });
    return r;
  };

  const cubo = {
    puestos,
    async get(clave: string) { const o = objetos.get(clave); return o ? respuesta(o) : null; },
    async head(clave: string) { const o = objetos.get(clave); return o ? respuesta(o) : null; },
    async put(clave: string, cuerpo: string, opciones: Record<string, any> = {}) {
      puestos.push({ clave, opciones });
      const esperada = opciones.onlyIf?.etagMatches;
      const actual = objetos.get(clave);
      if (esperada && (!actual || actual.etag !== esperada)) return null as any;
      const etag = `etag-${++serie}`;
      objetos.set(clave, { datos: cuerpo, meta: opciones.customMetadata ?? {}, etag });
      return { etag };
    },
    async list(opciones: { prefix?: string } = {}) {
      return {
        objects: [...objetos.entries()]
          .filter(([clave]) => clave.startsWith(opciones.prefix ?? ''))
          .map(([clave, o]) => ({ key: clave, httpEtag: o.etag, customMetadata: o.meta })),
      };
    },
    async delete(clave: string) { objetos.delete(clave); },
  };
  return cubo;
}

test('validarId acepta el formato que genera el cliente', () => {
  // Arrange
  const id = 'nodo-m3x9k2-ab12c';
  // Act
  const resultado = validarId(id);
  // Assert
  assert.equal(resultado, id);
});

test('validarId rechaza ids con rutas, mayúsculas o vacíos', () => {
  // Arrange
  const malos = ['', '../nodo-a-b', 'nodo-A-b', 'nodo-a', 'otro-a-b', 7];
  // Act & Assert
  for (const malo of malos) assert.throws(() => validarId(malo as string), EntradaInvalida);
});

test('leerNodo conserva el cuerpo y saca la metadata del diagrama', () => {
  // Arrange
  const cuerpo = {
    formato: 1,
    app: '0.18.0',
    datos: {
      diagram: { id: 'diagrama', name: '  Torre Norte  ', updatedAt: '2026-11-19T10:42:00.000Z' },
      devices: { d1: { id: 'd1' }, d2: { id: 'd2' } },
      connections: { c1: { id: 'c1' } },
    },
  };
  // Act
  const entrante = leerNodo(cuerpo);
  // Assert
  assert.equal(entrante.meta.nombre, 'Torre Norte');
  assert.equal(entrante.meta.equipos, 2);
  assert.equal(entrante.meta.conexiones, 1);
  assert.equal(entrante.meta.formato, 1);
  assert.equal(entrante.meta.app, '0.18.0');
  assert.deepEqual(JSON.parse(entrante.datos), cuerpo);
});

test('leerNodo rechaza cuerpo, formato, diagrama y nombre no válidos', () => {
  // Arrange
  const base = { formato: 1, datos: { diagram: { name: 'Torre' } } };
  const malos = [
    null,
    { datos: base.datos },
    { formato: 0, datos: base.datos },
    { formato: 1 },
    { formato: 1, datos: { diagram: {} } },
    { formato: 1, datos: { diagram: { name: '   ' } } },
    { formato: 1, datos: { diagram: { name: 'x'.repeat(201) } } },
  ];
  // Act & Assert
  for (const malo of malos) assert.throws(() => leerNodo(malo), EntradaInvalida);
});

test('leerNodo rechaza una fecha de actualización que no existe', () => {
  // Arrange
  const cuerpo = { formato: 1, datos: { diagram: { name: 'Torre', updatedAt: 'no-es-fecha' } } };
  // Act & Assert
  assert.throws(() => leerNodo(cuerpo), EntradaInvalida);
});

test('leerNodo rechaza más de 5000 equipos o 10000 cables', () => {
  // Arrange
  const muchos = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`x${i}`, { id: `x${i}` }]));
  // Act & Assert
  assert.throws(() => leerNodo({ formato: 1, datos: { diagram: { name: 'T' }, devices: muchos(5001) } }), EntradaInvalida);
  assert.throws(() => leerNodo({ formato: 1, datos: { diagram: { name: 'T' }, connections: muchos(10001) } }), EntradaInvalida);
});

test('carpetaDe normaliza el correo y siempre da 64 hexadecimales', async () => {
  // Arrange
  const correos = [' Ana@Ejemplo.MX ', 'ana@ejemplo.mx', 'ANA@ejemplo.mx'];
  // Act
  const carpetas = await Promise.all(correos.map(carpetaDe));
  // Assert
  assert.equal(new Set(carpetas).size, 1);
  assert.match(carpetas[0], /^[0-9a-f]{64}$/);
  assert.notEqual(await carpetaDe('beto@ejemplo.mx'), carpetas[0]);
});

test('las claves de nodo y tumba separan por carpeta y por id', () => {
  // Act & Assert
  assert.equal(claveNodo(carpeta, 'n1'), `t/${carpeta}/n1.json`);
  assert.equal(claveTumba(carpeta, 'n1'), `papelera/${carpeta}/n1.json`);
  assert.notEqual(claveNodo(carpeta, 'n1'), claveNodo(otro, 'n1'));
});

test('el almacén en memoria guarda, versiona y lee un nodo', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  // Act
  const version = await almacen.escribir(carpeta, 'n1', entrada(), null, false);
  const leido = await almacen.leer(carpeta, 'n1');
  // Assert
  assert.equal(version, 'v1');
  assert.equal(leido.etag, 'v1');
  assert.equal(leido.nombre, 'Torre Norte');
  assert.equal(JSON.parse(leido.datos).datos.diagram.name, 'Torre Norte');
});

test('el almacén en memoria lista solo los nodos de la carpeta de la sesión', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  await almacen.escribir(carpeta, 'n1', entrada('Ana'), null, false);
  await almacen.escribir(otro, 'n2', entrada('Beto'), null, false);
  // Act
  const propios = await almacen.listar(carpeta);
  const ajenos = await almacen.listar(otro);
  // Assert
  assert.deepEqual(propios.map(n => n.id), ['n1']);
  assert.deepEqual(ajenos.map(n => n.id), ['n2']);
  await assert.rejects(() => almacen.leer(carpeta, 'n2'), NoEncontrado);
});

test('escribir con una versión ajena lanza conflicto 409 sin sobrescribir', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  await almacen.escribir(carpeta, 'n1', entrada('Mía'), null, false);
  // Act & Assert
  await assert.rejects(
    () => almacen.escribir(carpeta, 'n1', entrada('Otra'), 'v0', false),
    (e: unknown) => e instanceof VersionDistinta && e.version === 'v1' && e.actualizado === '2026-11-19T10:42:00.000Z',
  );
  assert.equal((await almacen.leer(carpeta, 'n1')).nombre, 'Mía');
});

test('borrar mueve el nodo a la papelera y escribir sin restaurar responde 410', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  await almacen.escribir(carpeta, 'n1', entrada(), null, false);
  // Act
  await almacen.mandarAPapelera(carpeta, 'n1', 'v1');
  // Assert
  assert.deepEqual(await almacen.listar(carpeta), []);
  await assert.rejects(
    () => almacen.escribir(carpeta, 'n1', entrada(), null, false),
    (e: unknown) => e instanceof NodoBorrado && !Number.isNaN(Date.parse(e.fecha)),
  );
  await assert.rejects(() => almacen.leer(carpeta, 'n1'), NoEncontrado);
});

test('restaurar saca el nodo de la papelera y permite volver a subir', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  await almacen.escribir(carpeta, 'n1', entrada(), null, false);
  await almacen.mandarAPapelera(carpeta, 'n1', 'v1');
  // Act
  const version = await almacen.escribir(carpeta, 'n1', entrada('Restaurada'), null, true);
  await almacen.escribir(carpeta, 'n1', entrada('Editada'), version, false);
  // Assert
  assert.equal((await almacen.leer(carpeta, 'n1')).nombre, 'Editada');
});

test('borrar con versión ajena no toca el nodo', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  await almacen.escribir(carpeta, 'n1', entrada(), null, false);
  // Act & Assert
  await assert.rejects(() => almacen.mandarAPapelera(carpeta, 'n1', 'v0'), VersionDistinta);
  assert.equal((await almacen.leer(carpeta, 'n1')).nombre, 'Torre Norte');
});

test('el tope de 100 nodos se aplica al crear, no al actualizar', async () => {
  // Arrange
  const almacen = crearAlmacenNubeMemoria();
  for (let i = 0; i < 100; i++) await almacen.escribir(carpeta, `n${i}`, entrada(`Nodo ${i}`), null, false);
  // Act & Assert
  await assert.rejects(() => almacen.escribir(carpeta, 'n100', entrada(), null, false), TopeNodos);
  const version = (await almacen.leer(carpeta, 'n0')).etag;
  await almacen.escribir(carpeta, 'n0', entrada('Actualizado'), version, false);
  assert.equal((await almacen.leer(carpeta, 'n0')).nombre, 'Actualizado');
});

test('sin binding NODOS no hay almacén R2', () => {
  // Act & Assert
  assert.equal(crearAlmacenNubeR2({}), null);
});

test('el almacén R2 usa customMetadata y la versión del httpEtag', async () => {
  // Arrange
  const cubo = cuboFalso();
  const almacen = crearAlmacenNubeR2({ NODOS: cubo });
  assert.ok(almacen);
  // Act
  const version = await almacen.escribir(carpeta, 'n1', entrada(), null, false);
  await almacen.escribir(carpeta, 'n1', entrada('Editada'), version, false);
  const lista = await almacen.listar(carpeta);
  const leido = await almacen.leer(carpeta, 'n1');
  // Assert
  assert.equal(version, 'etag-1');
  assert.equal(cubo.puestos[0].clave, claveNodo(carpeta, 'n1'));
  assert.deepEqual(cubo.puestos[0].opciones.customMetadata, {
    nombre: 'Torre Norte', equipos: '2', conexiones: '1',
    actualizado: '2026-11-19T10:42:00.000Z', formato: '1', app: '0.18.0',
  });
  assert.deepEqual(cubo.puestos[1].opciones.onlyIf, { etagMatches: 'etag-1' });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].etag, 'etag-2');
  assert.equal(lista[0].nombre, 'Editada');
  assert.equal(leido.datos, entrada('Editada').datos);
});

test('el almacén R2 detecta el borrado remoto con head de la tumba', async () => {
  // Arrange
  const cubo = cuboFalso();
  const almacen = crearAlmacenNubeR2({ NODOS: cubo });
  assert.ok(almacen);
  await cubo.put(claveTumba(carpeta, 'n1'), '', { customMetadata: { borrado: '2026-11-19T11:00:00.000Z' } });
  // Act & Assert
  await assert.rejects(
    () => almacen.escribir(carpeta, 'n1', entrada(), null, false),
    (e: unknown) => e instanceof NodoBorrado && e.fecha === '2026-11-19T11:00:00.000Z',
  );
});

const SECRETO = 's'.repeat(40);
const ORIGEN = 'https://systecad.yskrow.com';
const ID = 'nodo-m3x9k2-ab12c';

function contexto(request: Request, env: Record<string, unknown>, id?: string, galleta?: string, origen = ORIGEN) {
  const headers = new Headers(request.headers);
  headers.set('origin', origen);
  if (galleta) headers.set('cookie', galleta);
  return { request: new Request(request, { headers }), env, params: id ? { id } : {} } as any;
}

async function sesion(correo = 'ana@ejemplo.mx') {
  return `${COOKIE}=${await firmarSesion(correo, SECRETO)}`;
}

function cuerpoNodo(nombre = 'Torre Norte') {
  return JSON.stringify({
    formato: 1, app: '0.18.0',
    datos: { diagram: { id: 'diagrama', name: nombre, updatedAt: '2026-11-19T10:42:00.000Z' }, devices: {}, connections: {} },
  });
}

test('GET /api/nodos exige sesión y entrega la carpeta de quien entra', async () => {
  // Arrange
  const env = { SESION_SECRETO: SECRETO, NODOS: cuboFalso() };
  // Act
  const sinSesion = await listarNodos(contexto(new Request(`${ORIGEN}/api/nodos`), env));
  const conSesion = await listarNodos(contexto(new Request(`${ORIGEN}/api/nodos`), env, undefined, await sesion()));
  const respuesta = await conSesion.json();
  // Assert
  assert.equal(sinSesion.status, 401);
  assert.equal(conSesion.status, 200);
  assert.equal(respuesta.nube, true);
  assert.equal(respuesta.carpeta, await carpetaDe('ana@ejemplo.mx'));
  assert.deepEqual(respuesta.nodos, []);
});

test('GET /api/nodos sin binding NODOS avisa de que la nube está apagada', async () => {
  // Act
  const respuesta = await listarNodos(contexto(new Request(`${ORIGEN}/api/nodos`), { SESION_SECRETO: SECRETO }, undefined, await sesion()));
  // Assert
  assert.deepEqual(await respuesta.json(), { nube: false, carpeta: '', nodos: [] });
});

test('PUT y GET /api/nodos/:id guardan y recuperan un nodo con su versión', async () => {
  // Arrange
  const env = { SESION_SECRETO: SECRETO, NODOS: cuboFalso() };
  const galleta = await sesion();
  const subida = new Request(`${ORIGEN}/api/nodos/${ID}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: cuerpoNodo(),
  });
  // Act
  const guardado = await subirNodo(contexto(subida, env, ID, galleta));
  const leido = await traerNodo(contexto(new Request(`${ORIGEN}/api/nodos/${ID}`), env, ID, galleta));
  const cuerpo = await leido.json();
  // Assert
  assert.equal(guardado.status, 200);
  assert.deepEqual(await guardado.json(), { version: 'etag-1' });
  assert.equal(leido.status, 200);
  assert.equal(cuerpo.version, 'etag-1');
  assert.deepEqual(JSON.parse(cuerpo.datos).datos.diagram.name, 'Torre Norte');
});

test('PUT con If-Match viejo responde 409 con la versión de la nube', async () => {
  // Arrange
  const env = { SESION_SECRETO: SECRETO, NODOS: cuboFalso() };
  const galleta = await sesion();
  const subir = (ifMatch?: string) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (ifMatch) headers['if-match'] = ifMatch;
    const peticion = new Request(`${ORIGEN}/api/nodos/${ID}`, { method: 'PUT', headers, body: cuerpoNodo() });
    return subirNodo(contexto(peticion, env, ID, galleta));
  };
  await subir();
  // Act
  const conflicto = await subir('"etag-0"');
  // Assert
  assert.equal(conflicto.status, 409);
  assert.deepEqual(await conflicto.json(), {
    tipo: 'conflicto', version: 'etag-1', actualizado: '2026-11-19T10:42:00.000Z',
  });
});

test('después de DELETE, PUT responde 410 con la fecha del borrado', async () => {
  // Arrange
  const env = { SESION_SECRETO: SECRETO, NODOS: cuboFalso() };
  const galleta = await sesion();
  const subir = () => subirNodo(contexto(new Request(`${ORIGEN}/api/nodos/${ID}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: cuerpoNodo(),
  }), env, ID, galleta));
  await subir();
  // Act
  const borrado = await borrarNodo(contexto(new Request(`${ORIGEN}/api/nodos/${ID}`, { method: 'DELETE' }), env, ID, galleta));
  const reintento = await subir();
  // Assert
  assert.equal(borrado.status, 204);
  assert.equal(reintento.status, 410);
  const cuerpo = await reintento.json();
  assert.equal(cuerpo.tipo, 'borrado');
  assert.ok(!Number.isNaN(Date.parse(cuerpo.borrado)));
});

test('los endpoints de nodo rechazan id ajeno, sin sesión y origen extraño', async () => {
  // Arrange
  const env = { SESION_SECRETO: SECRETO, NODOS: cuboFalso() };
  const galleta = await sesion();
  const subir = (origen = ORIGEN) => subirNodo(contexto(new Request(`${ORIGEN}/api/nodos/${ID}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: cuerpoNodo(),
  }), env, ID, galleta, origen));
  // Act & Assert
  assert.equal((await subirNodo(contexto(new Request(`${ORIGEN}/api/nodos/../mal`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: cuerpoNodo(),
  }), env, '../mal', galleta))).status, 400);
  assert.equal((await subirNodo(contexto(new Request(`${ORIGEN}/api/nodos/${ID}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: cuerpoNodo(),
  }), env, ID))).status, 401);
  assert.equal((await subir('https://evil.example')).status, 403);
});

test('atender traduce los errores de nube a 409, 410 y 404', async () => {
  // Arrange
  const casos: Array<[() => Promise<Response>, number, unknown]> = [
    [() => Promise.reject(new VersionDistinta('v9', '2026-11-19T10:30:00Z')), 409, { tipo: 'conflicto', version: 'v9', actualizado: '2026-11-19T10:30:00Z' }],
    [() => Promise.reject(new NodoBorrado('2026-11-19T11:00:00Z')), 410, { tipo: 'borrado', borrado: '2026-11-19T11:00:00Z' }],
    [() => Promise.reject(new TopeNodos()), 409, undefined],
    [() => Promise.reject(new NoEncontrado()), 404, undefined],
  ];
  // Act & Assert
  for (const [falla, status, cuerpo] of casos) {
    const respuesta = await atender(falla);
    assert.equal(respuesta.status, status);
    if (cuerpo) assert.deepEqual(await respuesta.json(), cuerpo);
  }
});
