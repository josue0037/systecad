// Página de entrada de la beta: "Iniciar sesión con Google" y nada más.
// El servidor verifica el token de Google y que el correo esté aprobado.
(function () {
  // versión de los términos: igual que functions/_lib/terminos.ts
  var TERMINOS = '2026-10-14';
  var mensaje = document.getElementById('mensaje');
  var acepto = document.getElementById('acepto');
  var boton = document.getElementById('boton-google');
  // el botón de Google se activa hasta marcar "Estoy de acuerdo"
  function alCambiar() {
    boton.style.opacity = acepto.checked ? '1' : '.4';
    boton.style.pointerEvents = acepto.checked ? 'auto' : 'none';
    boton.setAttribute('aria-disabled', acepto.checked ? 'false' : 'true');
    if (acepto.checked && mensaje.textContent.indexOf('de acuerdo') >= 0) avisar('');
  }
  acepto.addEventListener('change', alCambiar);
  function avisar(texto) { mensaje.textContent = texto; }

  function alEntrar(respuesta) {
    if (!acepto.checked) { avisar('Para entrar, marca que estás de acuerdo con los Términos de uso y el Aviso de privacidad.'); return; }
    avisar('Verificando…');
    fetch('/api/sesion', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credencial: respuesta.credential, acepto: TERMINOS }),
    }).then(function (r) {
      if (r.ok) { location.replace('/'); return; }
      return r.json().then(function (d) { avisar(d && d.error ? d.error : 'No se pudo entrar.'); });
    }).catch(function () { avisar('No hubo respuesta del servidor. Intenta de nuevo.'); });
  }

  function iniciar(clientId) {
    if (!window.google || !google.accounts) { setTimeout(function () { iniciar(clientId); }, 200); return; }
    google.accounts.id.initialize({ client_id: clientId, callback: alEntrar, ux_mode: 'popup', auto_select: false });
    google.accounts.id.renderButton(document.getElementById('boton-google'),
      { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'es', width: 280 });
  }

  fetch('/api/config', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d.googleClientId) { iniciar(d.googleClientId); alCambiar(); } else avisar('El login aún no está configurado.'); })
    .catch(function () { avisar('No se pudo cargar el login.'); });
})();
