/**
 * Lógica de la PWA: registra el Service Worker, ofrece la instalación
 * (Android e iOS) y controla la cámara pidiendo consentimiento antes.
 * Toda la asincronía se maneja con promesas (.then/.catch/.finally).
 */

/* Registro del Service Worker */

/** Registra el Service Worker al terminar de cargar la página, si el navegador lo soporta. */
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

/* Instalación de la app */

const btnInstalar = document.getElementById('btn-instalar');
const instruccionesIOS = document.getElementById('instrucciones-ios');
let eventoInstalacionDiferido = null;

/**
 * Android/Chrome: guarda el aviso de instalación para usarlo después.
 * 1. Evita que el navegador muestre su propio banner.
 * 2. Guarda el evento y muestra el botón "Instalar App".
 */
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  eventoInstalacionDiferido = event;
  btnInstalar.hidden = false;
});

/**
 * Abre el diálogo de instalación del navegador.
 * 1. Si no hay aviso guardado, no hace nada.
 * 2. Muestra el diálogo y espera la respuesta del usuario.
 * 3. Si acepta, oculta el botón. El aviso se descarta porque solo sirve una vez.
 */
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
      eventoInstalacionDiferido = null;
    });
});

/** Al terminar la instalación, oculta el botón y las instrucciones de iOS. */
window.addEventListener('appinstalled', () => {
  btnInstalar.hidden = true;
  instruccionesIOS.hidden = true;
  eventoInstalacionDiferido = null;
});

/**
 * Comprueba si el navegador es WebKit en iOS mediante una capacidad propia
 * de iOS, sin leer la cadena userAgent. Los navegadores de iOS exponen
 * navigator.standalone y ninguno dispara beforeinstallprompt.
 */
function detectarIOS() {
  return 'standalone' in window.navigator;
}

/**
 * Comprueba si la app se abrió desde su icono en la pantalla de inicio
 * y no desde el navegador. La primera condición sirve en iOS y la
 * segunda en el resto de navegadores.
 */
function detectarInstalada() {
  return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

const esIOS = detectarIOS();
const estaInstalada = detectarInstalada();

/** iOS no dispara beforeinstallprompt: se muestran las instrucciones manuales. */
if (esIOS && !estaInstalada) {
  instruccionesIOS.hidden = false;
}
/** 1. Referencias al DOM */
/* Control de la cámara */
const visorVideo = document.getElementById('visor-camara');
const mensajeEstado = document.getElementById('mensaje-estado');
const avisoPermiso = document.getElementById('aviso-permiso');
const avisoLente = document.getElementById('aviso-lente');
const btnPreparar = document.getElementById('btn-preparar-camara');
const btnConfirmar = document.getElementById('btn-confirmar-permiso');
const btnCancelar = document.getElementById('btn-cancelar-permiso');
const btnAlternar = document.getElementById('btn-alternar-camara');
const btnApagar = document.getElementById('btn-apagar-camara');

/** 2. Variables de estado */
/** Imagen de la cámara que está encendida; queda vacía cuando se apaga. */
let streamActual = null;
/** Cámara que se usará: 'environment' es la trasera y 'user' la frontal. */
let modoCamaraActual = 'environment';
/** Devuelve el nombre de la cámara para mostrarlo en pantalla. */

/** 3. Funciones auxiliares */
function nombreLente(modo) {
  return modo === 'environment' ? 'Trasera' : 'Frontal';
}
/** Muestra un mensaje en la franja inferior del visor de la cámara. */
function actualizarMensajeEstado(texto) {
  mensajeEstado.textContent = texto;
}
/**
 * Activa o desactiva los botones según si la cámara está encendida:
 * encendida permite cambiarla o apagarla; apagada, solo solicitar acceso.
 */
function actualizarControles() {
  const activa = streamActual !== null;
  btnPreparar.disabled = activa;
  btnAlternar.disabled = !activa;
  btnApagar.disabled = !activa;
}

/**
 * Apaga la cámara y libera el sensor.
 * Es obligatorio antes de abrir otra cámara: los móviles (sobre todo iOS)
 * no permiten tener dos cámaras abiertas a la vez.
 */
function detenerCamaraActiva() {
  if (streamActual) {
    streamActual.getTracks().forEach((track) => {
      track.stop();
    });
    streamActual = null;
  }
}

/** 4. Función principal de encendido */
/**
 * Enciende la cámara elegida y muestra su imagen en el visor.
 * 1. Apaga la cámara anterior y bloquea los botones mientras espera.
 * 2. Pide la cámara al navegador (solo funciona con HTTPS) y la conecta al video.
 * 3. Si falla, muestra un mensaje que explica el motivo.
 * 4. Al terminar, con éxito o con error, actualiza los botones.
 */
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
      return visorVideo.play().catch(() => { /* Se ignora: con autoplay y muted el video arranca solo */ });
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

/**
 * Paso 1 del consentimiento: muestra el aviso que explica para qué se usa
 * la cámara y cuál se encenderá. Todavía no pide ningún permiso.
 */
btnPreparar.addEventListener('click', () => {
  avisoLente.textContent = nombreLente(modoCamaraActual).toLowerCase();
  avisoPermiso.hidden = false;
  avisoPermiso.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

/**
 * Paso 2 del consentimiento: el usuario aceptó el aviso, así que se
 * enciende la cámara y el navegador muestra su propia solicitud de permiso.
 */
btnConfirmar.addEventListener('click', () => {
  avisoPermiso.hidden = true;
  iniciarCamara(modoCamaraActual);
});

/** El usuario rechazó el aviso: se cierra sin pedir ningún permiso. */
btnCancelar.addEventListener('click', () => {
  avisoPermiso.hidden = true;
  actualizarMensajeEstado('Cámara apagada. No se solicitó ningún permiso.');
});

/** Cambia entre la cámara trasera y la frontal y la vuelve a encender. */
btnAlternar.addEventListener('click', () => {
  modoCamaraActual = modoCamaraActual === 'environment' ? 'user' : 'environment';
  iniciarCamara(modoCamaraActual);
});

/** Apaga la cámara, vacía el visor y actualiza el mensaje y los botones. */
btnApagar.addEventListener('click', () => {
  detenerCamaraActiva();
  visorVideo.srcObject = null;
  actualizarMensajeEstado('Cámara apagada.');
  actualizarControles();
});

/**
 * Si la app pasa a segundo plano con la cámara encendida, la apaga
 * para proteger la privacidad y ahorrar batería.
 */
document.addEventListener('visibilitychange', () => {
  if (document.hidden && streamActual) {
    detenerCamaraActiva();
    visorVideo.srcObject = null;
    actualizarMensajeEstado('Cámara apagada al salir de la app.');
    actualizarControles();
  }
});

actualizarControles();
