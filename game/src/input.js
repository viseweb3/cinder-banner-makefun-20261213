// Mouse and keyboard translation. The game logic receives plain
// canvas coordinates and key names; scaling for smaller windows and
// high-DPI displays is handled here once.

import { VIEW } from './config.js';

export function attachInput(canvas, handlers) {
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (VIEW.width / rect.width),
      y: (event.clientY - rect.top) * (VIEW.height / rect.height),
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    handlers.onHover(p.x, p.y);
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    handlers.onClick(p.x, p.y);
  });
  canvas.addEventListener('mouseleave', () => handlers.onHover(-1, -1));

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(key)) {
      event.preventDefault();
    }
    handlers.onKey(key);
  });

  // Fit the 1280x720 stage into whatever window hosts it.
  function fit() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.style.width = Math.floor(VIEW.width * scale) + 'px';
    canvas.style.height = Math.floor(VIEW.height * scale) + 'px';
  }
  window.addEventListener('resize', fit);
  fit();
}
