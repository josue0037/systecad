// Página de entrada de la beta: entrar con Google, con acceso rápido para
// quien ya entró en este equipo. El servidor verifica el token de Google, que
// el correo esté aprobado y si ya aceptó la versión vigente de los términos.
(function () {
  // versión de los términos: igual que functions/_lib/terminos.ts
  var TERMINOS = '2026-10-14';
  var MEMORIA = 'systecad-entrada';   // { nombre, correo } de la última cuenta que entró aquí
  var MANTENER = 'systecad-mantener'; // '1' o '0': la casilla "Mantener la sesión abierta"
  var $ = function (id) { return document.getElementById(id); };
  var mensaje = $('mensaje');
  var acepto = $('acepto');
  var mantener = $('mantener');
  var botonAceptar = $('boton-aceptar');
  var pendiente = null;  // credencial de Google que espera la casilla de términos
  var enviando = false;
  var respaldo = null;   // temporizador del acceso rápido

  function leer(clave) { try { return localStorage.getItem(clave); } catch (e) { return null; } }
  function guardar(clave, valor) { try { if (valor === null) localStorage.removeItem(clave); else localStorage.setItem(clave, valor); } catch (e) { /* sin almacenamiento */ } }
  function avisar(texto, info) { mensaje.textContent = texto; mensaje.className = info ? 'info' : ''; }

  var memoria = null;
  try { memoria = JSON.parse(leer(MEMORIA) || 'null'); } catch (e) { memoria = null; }
  if (!memoria || typeof memoria.correo !== 'string' || typeof memoria.nombre !== 'string') memoria = null;
  var salio = /[?&]salio=1/.test(location.search);
  if (salio && history.replaceState) history.replaceState(null, '', '/entrar');

  mantener.checked = leer(MANTENER) !== '0';
  mantener.addEventListener('change', function () { guardar(MANTENER, mantener.checked ? '1' : '0'); });

  function mostrarRapido() {
    $('rapido').hidden = false;
    $('nuevo').hidden = true;
    $('rapido-nombre').textContent = memoria.nombre;
    $('rapido-correo').textContent = memoria.correo;
    $('rapido-inicial').textContent = (memoria.nombre.trim()[0] || '?').toUpperCase();
  }
  function mostrarNuevo(texto) {
    $('nuevo').hidden = false;
    if (texto) $('ayuda-google').textContent = texto;
  }
  if (memoria) mostrarRapido();

  $('otra-cuenta').addEventListener('click', function () {
    guardar(MEMORIA, null);
    memoria = null;
    $('rapido').hidden = true;
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
    mostrarNuevo('Toca el botón y elige la cuenta de Google con la que quieres entrar.');
    avisar('');
  });

  acepto.addEventListener('change', function () {
    botonAceptar.disabled = !acepto.checked;
    if (acepto.checked) avisar('');
  });
  botonAceptar.addEventListener('click', function () {
    if (!acepto.checked) { avisar('Marca que estás de acuerdo para poder entrar.'); return; }
    if (pendiente) enviar(pendiente, true);
    else avisar('Ahora elige tu cuenta de Google para entrar.', true);
  });

  function enviar(credencial, conTerminos) {
    if (enviando) return;
    enviando = true;
    clearTimeout(respaldo);
    avisar('Verificando…', true);
    var cuerpo = { credencial: credencial, mantener: mantener.checked };
    if (conTerminos) cuerpo.acepto = TERMINOS;
    fetch('/api/sesion', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        enviando = false;
        if (r.ok) {
          guardar(MEMORIA, JSON.stringify({ nombre: d.nombre || d.correo || '', correo: d.correo || '' }));
          avisar('Entrando…', true);
          location.replace('/');
          return;
        }
        if (r.status === 409 && d.codigo === 'TERMINOS') {
          pendiente = credencial;
          // la cuenta ya está elegida: solo queda la casilla
          $('terminos').hidden = false;
          $('nuevo').hidden = true;
          $('rapido').hidden = true;
          avisar('');
          acepto.focus();
          return;
        }
        if (r.status === 401 && pendiente) { // la credencial de Google venció: hay que elegir la cuenta otra vez
          pendiente = null;
          mostrarNuevo('Vuelve a elegir tu cuenta de Google; tu casilla sigue marcada.');
        }
        avisar(d && d.error ? d.error : 'No se pudo entrar.');
      });
    }).catch(function () { enviando = false; avisar('No hubo respuesta del servidor. Intenta de nuevo.'); });
  }

  // si ya se marcó la casilla de términos, va con la credencial nueva
  function alEntrar(respuesta) { enviar(respuesta.credential, !$('terminos').hidden && acepto.checked); }

  function usarRespaldo() {
    if (enviando) return;
    mostrarNuevo('Si no se abrió la ventana de Google, usa este botón.');
    avisar('');
  }

  $('boton-rapido').addEventListener('click', function () {
    if (!window.google || !google.accounts) { avisar('Cargando Google… intenta en un momento.'); return; }
    avisar('Abriendo tu cuenta de Google…', true);
    clearTimeout(respaldo);
    respaldo = setTimeout(usarRespaldo, 6000);
    google.accounts.id.prompt(function (aviso) {
      var noSalio = (aviso.isNotDisplayed && aviso.isNotDisplayed()) || (aviso.isSkippedMoment && aviso.isSkippedMoment());
      if (noSalio) { clearTimeout(respaldo); usarRespaldo(); }
    });
  });

  function iniciar(clientId) {
    if (!window.google || !google.accounts) { setTimeout(function () { iniciar(clientId); }, 200); return; }
    google.accounts.id.initialize({
      client_id: clientId,
      callback: alEntrar,
      ux_mode: 'popup',
      context: 'signin',
      // acceso rápido: con la cuenta recordada, Google puede entrar sin pedir que se elija
      auto_select: !!memoria && !salio,
      login_hint: memoria ? memoria.correo : undefined,
      use_fedcm_for_prompt: true,
      cancel_on_tap_outside: true,
    });
    if (salio) google.accounts.id.disableAutoSelect();
    google.accounts.id.renderButton($('boton-google'),
      { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'es', width: 280 });
  }

  fetch('/api/config', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d.googleClientId) iniciar(d.googleClientId); else avisar('El login aún no está configurado.'); })
    .catch(function () { avisar('No se pudo cargar el login.'); });
})();
