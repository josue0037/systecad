/**
 * Apps Script de la hoja de la beta de Systecad.
 *
 * Se pega en Extensiones → Apps Script de la hoja de Google y se publica como
 * aplicación web (Ejecutar como: yo; Quién tiene acceso: cualquier persona).
 * Solo responde a quien manda la clave guardada en Propiedades del script → CLAVE,
 * que conocen la función de Cloudflare y la acción de GitHub. El navegador
 * de los técnicos nunca la ve.
 *
 * Pestañas que crea solas la primera vez: Feedback, Tecnicos, Validaciones.
 * En Tecnicos, Josue registra a cada técnico aprobado: correo, nombre y "sí" en
 * Validador si puede validar fichas. Solo los correos registrados aquí pueden
 * entrar a la beta (la lista de acceso es esta pestaña). El nombre que aparece en el feedback y en
 * las validaciones sale de aquí según el correo de la sesión, nunca de lo que
 * escriba el técnico, para que nadie pueda firmar como otra persona.
 */

var LIMITE_FEEDBACK_DIA = 20;
var LIMITE_VALIDACIONES_DIA = 60;

var PESTANAS = {
  Feedback: ['Fecha', 'Nombre', 'Correo', 'Tipo', 'Ficha', 'Comentario', 'Pantalla', 'Dispositivo', 'Versión', 'Topología', 'Estado'],
  Tecnicos: ['Correo', 'Nombre', 'Validador', 'Aceptó términos'],
  Validaciones: ['Fecha', 'Nombre', 'Correo', 'Ficha', 'Decisión', 'Motivo', 'Versión', 'Estado PR', 'PR'],
};

function doPost(e) {
  try {
    var datos = JSON.parse(e.postData.contents);
    if (!claveValida_(datos.clave)) return responder_({ ok: false, error: 'clave' });
    switch (datos.accion) {
      case 'estado': return responder_(estado_(datos));
      case 'feedback': return responder_(feedback_(datos));
      case 'validacion': return responder_(validacion_(datos));
      case 'topologia_leer': return responder_(topologiaLeer_(datos));
      case 'topologia_guardar': return responder_(topologiaGuardar_(datos));
      case 'topologia_foto_guardar': return responder_(topologiaFotoGuardar_(datos));
      case 'topologia_foto_leer': return responder_(topologiaFotoLeer_(datos));
      case 'pendientes': return responder_(pendientes_());
      case 'marcar': return responder_(marcar_(datos));
      default: return responder_({ ok: false, error: 'acción desconocida' });
    }
  } catch (err) {
    console.error(err);
    return responder_({ ok: false, error: 'error interno' });
  }
}

function doGet() {
  return responder_({ ok: false, error: 'solo POST' });
}

function responder_(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}

function claveValida_(clave) {
  var guardada = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!guardada || guardada.length < 32 || typeof clave !== 'string' || clave.length !== guardada.length) return false;
  var diferencia = 0;
  for (var i = 0; i < guardada.length; i++) diferencia |= guardada.charCodeAt(i) ^ clave.charCodeAt(i);
  return diferencia === 0;
}

function pestana_(nombre) {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = libro.getSheetByName(nombre);
  if (!hoja) {
    hoja = libro.insertSheet(nombre);
    hoja.appendRow(PESTANAS[nombre]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, PESTANAS[nombre].length).setFontWeight('bold');
  }
  return hoja;
}

/** Nada se guarda como fórmula: lo que empieza con = + - @ lleva apóstrofo. */
function celda_(valor) {
  var texto = valor === undefined || valor === null ? '' : String(valor);
  return /^[=+\-@\t\r]/.test(texto) ? "'" + texto : texto;
}

function correo_(valor) {
  return String(valor || '').trim().toLowerCase();
}

/** Nombre y permiso registrados para el correo; sin registro, el nombre es el propio correo. */
function tecnico_(correo) {
  var filas = pestana_('Tecnicos').getDataRange().getValues();
  for (var i = 1; i < filas.length; i++) {
    if (correo_(filas[i][0]) !== correo) continue;
    var nombre = String(filas[i][1] || '').trim();
    var validador = /^(s[ií]|si|x|true|1)$/i.test(String(filas[i][2]).trim());
    return { nombre: nombre || correo, registrado: true, validador: validador, fila: i + 1, aceptado: String(filas[i][3] || '') };
  }
  return { nombre: correo, registrado: false, validador: false };
}

/** Constancia en Tecnicos (columna D) de la versión de los términos que aceptó al entrar; devuelve la versión anotada. */
function anotarAceptacion_(t, version) {
  if (!t.registrado || typeof version !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(version)) return '';
  if (t.aceptado.indexOf(version + ' ') === 0) return version;
  var hoja = pestana_('Tecnicos');
  if (!String(hoja.getRange(1, 4).getValue())) hoja.getRange(1, 4).setValue('Aceptó términos').setFontWeight('bold');
  hoja.getRange(t.fila, 4).setValue(version + ' · aceptó el ' + new Date().toISOString());
  return version;
}

/** Cuenta por correo y por día, para frenar abusos aunque alguien pase el resto. */
function limite_(tipo, correo, maximo) {
  var cache = CacheService.getScriptCache();
  var clave = tipo + ':' + Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd') + ':' + correo;
  var usados = Number(cache.get(clave) || 0);
  if (usados >= maximo) return false;
  cache.put(clave, String(usados + 1), 6 * 60 * 60);
  return true;
}

function agregar_(nombre, fila) {
  var candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try { pestana_(nombre).appendRow(fila.map(celda_)); } finally { candado.releaseLock(); }
}

function estado_(datos) {
  var correo = correo_(datos.correo);
  var filas = pestana_('Validaciones').getDataRange().getValues();
  var pendientes = [];
  for (var i = 1; i < filas.length; i++) {
    var estadoPr = filas[i][7];
    if (estadoPr === 'pendiente' || estadoPr === 'en PR') pendientes.push({ ficha: String(filas[i][3]), decision: String(filas[i][4]), nombre: String(filas[i][1]) });
  }
  var t = tecnico_(correo);
  var aceptada = anotarAceptacion_(t, datos.acepto);
  // versión de los términos que ya aceptó (columna D), para no volver a pedirlos al entrar
  var terminos = aceptada || (t.registrado ? (String(t.aceptado).match(/^\d{4}-\d{2}-\d{2}/) || [''])[0] : '');
  return { ok: true, registrado: t.registrado, nombre: t.nombre, validador: t.validador, terminos: terminos, pendientes: pendientes };
}

function feedback_(datos) {
  var correo = correo_(datos.correo);
  if (!limite_('feedback', correo, LIMITE_FEEDBACK_DIA)) return { ok: false, codigo: 'LIMITE', error: 'Llegaste al límite de ' + LIMITE_FEEDBACK_DIA + ' comentarios por día.' };
  agregar_('Feedback', [new Date().toISOString(), tecnico_(correo).nombre, correo, datos.tipo, datos.ficha, datos.texto, datos.pantalla,
    datos.dispositivo, datos.version, datos.topologia, 'nuevo']);
  return { ok: true };
}

function validacion_(datos) {
  var correo = correo_(datos.correo);
  var t = tecnico_(correo);
  if (!t.validador) return { ok: false, codigo: 'SIN_PERMISO', error: 'Tu correo no tiene permiso de validador.' };
  if (datos.decision !== 'VALIDAR' && datos.decision !== 'RECHAZAR') return { ok: false, error: 'decisión no válida' };
  if (!limite_('validacion', correo, LIMITE_VALIDACIONES_DIA)) return { ok: false, codigo: 'LIMITE', error: 'Llegaste al límite de validaciones de hoy.' };
  agregar_('Validaciones', [new Date().toISOString(), t.nombre, correo, datos.ficha, datos.decision, datos.motivo, datos.version, 'pendiente', '']);
  return { ok: true };
}

/** Para la acción de GitHub: validaciones que aún no van en un PR. */
function pendientes_() {
  var filas = pestana_('Validaciones').getDataRange().getValues();
  var lista = [];
  for (var i = 1; i < filas.length; i++) {
    if (filas[i][7] !== 'pendiente') continue;
    lista.push({ fila: i + 1, fecha: String(filas[i][0]), nombre: String(filas[i][1]), correo: String(filas[i][2]),
      ficha: String(filas[i][3]), decision: String(filas[i][4]), motivo: String(filas[i][5]) });
  }
  return { ok: true, validaciones: lista };
}

/** La acción de GitHub marca las filas que ya van en un PR. */
function marcar_(datos) {
  var hoja = pestana_('Validaciones');
  var candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    (datos.filas || []).forEach(function (fila) {
      if (typeof fila !== 'number' || fila < 2 || fila > hoja.getLastRow()) return;
      if (hoja.getRange(fila, 8).getValue() !== 'pendiente') return;
      hoja.getRange(fila, 8, 1, 2).setValues([['en PR', celda_(datos.pr)]]);
    });
  } finally { candado.releaseLock(); }
  return { ok: true };
}

// El lienzo compartido se guarda en fragmentos porque Sheets limita el texto de cada celda.
var TAMANO_FRAGMENTO_TOPOLOGIA = 40000;
var MAXIMO_TOPOLOGIA = 5 * 1024 * 1024;
var MAXIMO_FOTO = 750 * 1024;

function hojaTopologia_(candadoTomado) {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = libro.getSheetByName('Topologia beta');
  if (!hoja) {
    var candado = candadoTomado ? null : LockService.getScriptLock();
    if (candado) candado.waitLock(10000);
    try {
      hoja = libro.getSheetByName('Topologia beta');
      if (!hoja) {
        hoja = libro.insertSheet('Topologia beta');
        hoja.getRange(1, 1, 1, 4).setValues([['Revisión', 'Actualizado', 'Técnico', 'Fragmentos']]).setFontWeight('bold');
        hoja.setFrozenRows(1);
      }
    } finally { if (candado) candado.releaseLock(); }
  }
  return hoja;
}

function autorizarTecnico_(correo) {
  var t = tecnico_(correo_(correo));
  if (!t.registrado) return null;
  return t;
}

function estadoTopologia_(hojaExistente, candadoTomado) {
  var hoja = hojaExistente || hojaTopologia_(candadoTomado);
  if (hoja.getLastRow() < 2) return { revision: 0, topologia: null, autor: '', actualizado: '' };
  var meta = hoja.getRange(2, 1, 1, Math.max(4, hoja.getLastColumn())).getValues()[0];
  var cantidad = Number(meta[3]) || 0;
  if (!cantidad) return { revision: Number(meta[0]) || 0, topologia: null, autor: String(meta[2] || ''), actualizado: String(meta[1] || '') };
  var fragmentos = hoja.getRange(2, 5, 1, cantidad).getValues()[0];
  var texto = fragmentos.map(String).join('');
  return { revision: Number(meta[0]) || 0, topologia: JSON.parse(texto), autor: String(meta[2] || ''), actualizado: String(meta[1] || '') };
}

function topologiaLeer_(datos) {
  if (!autorizarTecnico_(datos.correo)) return { ok: false, codigo: 'SIN_PERMISO', error: 'Tu correo ya no tiene acceso a la beta.' };
  var candado = LockService.getScriptLock();
  candado.waitLock(10000);
  var estado;
  try { estado = estadoTopologia_(null, true); } finally { candado.releaseLock(); }
  estado.ok = true;
  return estado;
}

function topologiaGuardar_(datos) {
  var tecnico = autorizarTecnico_(datos.correo);
  if (!tecnico) return { ok: false, codigo: 'SIN_PERMISO', error: 'Tu correo ya no tiene acceso a la beta.' };
  if (!Number.isSafeInteger(datos.revision) || datos.revision < 0 || typeof datos.topologia !== 'string' || datos.topologia.length > MAXIMO_TOPOLOGIA) {
    return { ok: false, error: 'La topología excede el tamaño permitido o no es válida.' };
  }
  var topologia;
  try { topologia = JSON.parse(datos.topologia); } catch (_) { return { ok: false, error: 'La topología no es JSON válido.' }; }
  if (!topologia || typeof topologia !== 'object' || Array.isArray(topologia)) return { ok: false, error: 'La topología no es válida.' };
  var candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    var hoja = hojaTopologia_(true);
    var actual = estadoTopologia_(hoja, true);
    if (actual.revision !== datos.revision) return { ok: true, conflicto: true, revision: actual.revision, autor: actual.autor, actualizado: actual.actualizado };
    var texto = JSON.stringify(topologia);
    var partes = [];
    for (var i = 0; i < texto.length; i += TAMANO_FRAGMENTO_TOPOLOGIA) partes.push(texto.slice(i, i + TAMANO_FRAGMENTO_TOPOLOGIA));
    var anchoAnterior = Math.max(0, hoja.getLastColumn() - 4);
    if (anchoAnterior) hoja.getRange(2, 5, 1, anchoAnterior).clearContent();
    hoja.getRange(2, 1, 1, 4 + partes.length).setValues([[actual.revision + 1, new Date().toISOString(), tecnico.nombre, partes.length].concat(partes)]);
    return { ok: true, revision: actual.revision + 1, autor: tecnico.nombre, actualizado: new Date().toISOString() };
  } finally { candado.releaseLock(); }
}

function topologiaFotoGuardar_(datos) {
  var tecnico = autorizarTecnico_(datos.correo);
  if (!tecnico) return { ok: false, codigo: 'SIN_PERMISO', error: 'Tu correo ya no tiene acceso a la beta.' };
  if (['image/jpeg', 'image/png', 'image/webp'].indexOf(datos.mime) < 0 || typeof datos.base64 !== 'string' || datos.base64.length > MAXIMO_FOTO * 4 / 3 + 8) {
    return { ok: false, error: 'La foto debe ser JPG, PNG o WebP de hasta 550 KB.' };
  }
  var bytes;
  try { bytes = Utilities.base64Decode(datos.base64); } catch (_) { return { ok: false, error: 'La foto no es válida.' }; }
  if (!bytes.length || bytes.length > MAXIMO_FOTO) return { ok: false, error: 'La foto debe pesar hasta 550 KB.' };
  var blob = Utilities.newBlob(bytes, datos.mime, 'foto-topologia-' + Date.now());
  var archivo = carpetaFotos_().createFile(blob);
  archivo.setDescription('systecad-beta:' + correo_(datos.correo));
  return { ok: true, id: archivo.getId() };
}

function carpetaFotos_() {
  var propiedades = PropertiesService.getScriptProperties();
  var id = propiedades.getProperty('CARPETA_FOTOS_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (_) { propiedades.deleteProperty('CARPETA_FOTOS_ID'); }
  }
  var candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    id = propiedades.getProperty('CARPETA_FOTOS_ID');
    if (id) {
      try { return DriveApp.getFolderById(id); } catch (_) { propiedades.deleteProperty('CARPETA_FOTOS_ID'); }
    }
    var carpeta = DriveApp.createFolder('Systecad beta · Fotos del lienzo compartido');
    propiedades.setProperty('CARPETA_FOTOS_ID', carpeta.getId());
    return carpeta;
  } finally { candado.releaseLock(); }
}

/** Ejecutar una vez en Apps Script para aprobar el acceso privado a Drive antes de publicar. */
function autorizarFotos() { return DriveApp.getRootFolder().getId(); }

function topologiaFotoLeer_(datos) {
  var correo = correo_(datos.correo);
  if (!autorizarTecnico_(correo)) return { ok: false, codigo: 'SIN_PERMISO', error: 'Tu correo ya no tiene acceso a la beta.' };
  if (typeof datos.id !== 'string' || !/^[a-zA-Z0-9_-]{10,100}$/.test(datos.id)) return { ok: false, error: 'La foto no es válida.' };
  try {
    var archivo = DriveApp.getFileById(datos.id);
    if (archivo.getDescription() !== 'systecad-beta:' + correo && !topologiaTieneFoto_(leerEstadoTopologia_().topologia, datos.id)) {
      return { ok: false, error: 'La foto no pertenece al lienzo compartido.' };
    }
    var mime = archivo.getMimeType();
    if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0 || archivo.getSize() > MAXIMO_FOTO) return { ok: false, error: 'La foto no es válida.' };
    return { ok: true, mime: mime, base64: Utilities.base64Encode(archivo.getBlob().getBytes()) };
  } catch (_) { return { ok: false, error: 'No se encontró la foto.' }; }
}

function leerEstadoTopologia_() {
  var candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try { return estadoTopologia_(null, true); } finally { candado.releaseLock(); }
}

function topologiaTieneFoto_(valor, id) {
  if (!valor || typeof valor !== 'object') return false;
  if (Array.isArray(valor)) return valor.some(function (item) { return topologiaTieneFoto_(item, id); });
  if (typeof valor.uri === 'string' && valor.uri.indexOf('/api/topologia/foto?id=' + encodeURIComponent(id)) >= 0) return true;
  if (typeof valor.photo === 'string' && valor.photo.indexOf('/api/topologia/foto?id=' + encodeURIComponent(id)) >= 0) return true;
  return Object.keys(valor).some(function (key) { return topologiaTieneFoto_(valor[key], id); });
}
