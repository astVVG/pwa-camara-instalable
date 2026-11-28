/* PWA Cámara Instalable — JavaScript Vanilla (solo .then/.catch/.finally) */

/* ============================================================
   1. Registro del Service Worker
   ============================================================ */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((registro) => {
        console.log('[PWA] Service Worker activo. Scope:', registro.scope);
      })
      .catch((error) => {
        console.error('[PWA] Falló el registro del Service Worker:', error);
      });
  });
}

/* ============================================================
   2. Instalabilidad
   ============================================================ */
const btnInstalar = document.getElementById('btn-instalar');
const instruccionesIOS = document.getElementById('instrucciones-ios');
let eventoInstalacionDiferido = null;

// Android / Chrome: interceptamos el evento para ofrecer nuestro propio botón
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  eventoInstalacionDiferido = event;
  btnInstalar.hidden = false;
});

btnInstalar.addEventListener('click', () => {
  if (!eventoInstalacionDiferido) {
    return;
  }
  eventoInstalacionDiferido.prompt();
  eventoInstalacionDiferido.userChoice
    .then((resultado) => {
      if (resultado.outcome === 'accepted') {
        btnInstalar.hidden = true;
      }
    })
    .catch((error) => {
      console.error('[PWA] Error en el flujo de instalación:', error);
    })
    .finally(() => {
      // El evento solo puede usarse una vez
      eventoInstalacionDiferido = null;
    });
});

window.addEventListener('appinstalled', () => {
  btnInstalar.hidden = true;
  instruccionesIOS.hidden = true;
  eventoInstalacionDiferido = null;
});

// iOS / Safari: no existe beforeinstallprompt -> instrucciones manuales
function detectarIOS() {
  const ua = window.navigator.userAgent;
  const esIPhoneOIPad = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ se identifica como Mac pero tiene pantalla táctil
  const esIPadModerno = ua.includes('Macintosh') && navigator.maxTouchPoints > 1;
  return esIPhoneOIPad || esIPadModerno;
}

function detectarInstalada() {
  return window.navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
}

const esIOS = detectarIOS();
const estaInstalada = detectarInstalada();

if (esIOS && !estaInstalada) {
  instruccionesIOS.hidden = false;
}

/* ============================================================
   3. Control de cámara
   ============================================================ */
const visorVideo = document.getElementById('visor-camara');
const mensajeEstado = document.getElementById('mensaje-estado');
const avisoPermiso = document.getElementById('aviso-permiso');
const avisoLente = document.getElementById('aviso-lente');
const btnPreparar = document.getElementById('btn-preparar-camara');
const btnConfirmar = document.getElementById('btn-confirmar-permiso');
const btnCancelar = document.getElementById('btn-cancelar-permiso');
const btnAlternar = document.getElementById('btn-alternar-camara');
const btnApagar = document.getElementById('btn-apagar-camara');

let streamActual = null;
let modoCamaraActual = 'environment'; // 'environment' = trasera | 'user' = frontal

function nombreLente(modo) {
  return modo === 'environment' ? 'Trasera' : 'Frontal';
}

function actualizarMensajeEstado(texto) {
  mensajeEstado.textContent = texto;
}

function actualizarControles() {
  const activa = streamActual !== null;
  btnPreparar.disabled = activa;
  btnAlternar.disabled = !activa;
  btnApagar.disabled = !activa;
}

// Libera el sensor: obligatorio antes de abrir otra cámara
function detenerCamaraActiva() {
  if (streamActual) {
    streamActual.getTracks().forEach((track) => {
      track.stop();
    });
    streamActual = null;
  }
}

function iniciarCamara(modo) {
  detenerCamaraActiva();
  btnAlternar.disabled = true;
  btnApagar.disabled = true;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    actualizarMensajeEstado('Este navegador no soporta acceso a cámara (se requiere HTTPS).');
    actualizarControles();
    return Promise.resolve();
  }

  const restricciones = {
    video: { facingMode: modo },
    audio: false
  };

  actualizarMensajeEstado('Solicitando cámara…');

  return navigator.mediaDevices.getUserMedia(restricciones)
    .then((stream) => {
      streamActual = stream;
      visorVideo.srcObject = stream;
      // Algunos navegadores móviles no inician el autoplay solos
      return visorVideo.play().catch(() => { /* autoplay ya lo maneja el atributo */ });
    })
    .then(() => {
      actualizarMensajeEstado(`Cámara activa (${nombreLente(modo)})`);
    })
    .catch((error) => {
      detenerCamaraActiva();
      visorVideo.srcObject = null;

      if (error.name === 'NotAllowedError') {
        actualizarMensajeEstado('Permiso denegado. Habilita el acceso a la cámara en los ajustes de tu navegador.');
      } else if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
        actualizarMensajeEstado('No se detectó el sensor de cámara solicitado en este dispositivo.');
      } else if (error.name === 'NotReadableError') {
        actualizarMensajeEstado('La cámara está siendo usada por otra aplicación.');
      } else {
        actualizarMensajeEstado(`Error al acceder al hardware: ${error.message}`);
      }
    })
    .finally(() => {
      actualizarControles();
    });
}

/* ---- Flujo de Pre-Permiso (UX ética) ---- */

// Paso 1: solo mostramos el aviso explicativo, NO tocamos el hardware
btnPreparar.addEventListener('click', () => {
  avisoLente.textContent = nombreLente(modoCamaraActual).toLowerCase();
  avisoPermiso.hidden = false;
  avisoPermiso.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

// Paso 2: consentimiento consciente -> ahora sí se dispara el diálogo nativo
btnConfirmar.addEventListener('click', () => {
  avisoPermiso.hidden = true;
  iniciarCamara(modoCamaraActual);
});

btnCancelar.addEventListener('click', () => {
  avisoPermiso.hidden = true;
  actualizarMensajeEstado('Cámara apagada. No se solicitó ningún permiso.');
});

/* ---- Alternar lente y apagar ---- */

btnAlternar.addEventListener('click', () => {
  modoCamaraActual = modoCamaraActual === 'environment' ? 'user' : 'environment';
  iniciarCamara(modoCamaraActual);
});

btnApagar.addEventListener('click', () => {
  detenerCamaraActiva();
  visorVideo.srcObject = null;
  actualizarMensajeEstado('Cámara apagada.');
  actualizarControles();
});

// Si la app pasa a segundo plano, liberamos el sensor (privacidad y batería)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && streamActual) {
    detenerCamaraActiva();
    visorVideo.srcObject = null;
    actualizarMensajeEstado('Cámara apagada al salir de la app.');
    actualizarControles();
  }
});

actualizarControles();
