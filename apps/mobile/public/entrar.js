// Página de entrada de la beta: "Iniciar sesión con Google" y nada más.
// El servidor verifica el token de Google y que el correo esté aprobado.
(function () {
  var mensaje = document.getElementById('mensaje');
  function avisar(texto) { mensaje.textContent = texto; }

  function alEntrar(respuesta) {
    avisar('Verificando…');
    fetch('/api/sesion', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credencial: respuesta.credential }),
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
    .then(function (d) { if (d.googleClientId) iniciar(d.googleClientId); else avisar('El login aún no está configurado.'); })
    .catch(function () { avisar('No se pudo cargar el login.'); });
})();
