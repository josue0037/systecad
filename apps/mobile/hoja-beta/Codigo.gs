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
