(() => {
  'use strict';

  let pending = false;

  const fsElement = () =>
    document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null;

  const enterFullscreen = () => {
    if (fsElement() || pending) return;
    const el = document.documentElement;
    const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (!fn) return;
    try {
      const result = fn.call(el);
      if (result && typeof result.then === 'function') {
        pending = true;
        result.then(
          () => {
            pending = false;
          },
          () => {
            pending = false;
          }
        );
      } else {
        pending = true;
        setTimeout(() => {
          pending = false;
        }, 500);
      }
    } catch (_) {
      // ignore
    }
  };

  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'click', 'keydown']) {
    document.addEventListener(ev, enterFullscreen, { capture: true, passive: true });
  }
  document.addEventListener('fullscreenchange', () => {
    pending = false;
  });
  document.addEventListener('webkitfullscreenchange', () => {
    pending = false;
  });

  enterFullscreen();
})();
