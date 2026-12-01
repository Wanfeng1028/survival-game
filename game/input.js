// Keyboard and mouse input for Emberwild. Keys are read as a live set each
// frame; clicks are queued so one press is never eaten by a slow frame.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.clickQueue = [];
    this.pressedQueue = [];
    this.left = false;
    this.right = false;
    this.up = false;
    this.down = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      const k = e.key.toLowerCase();
      if (!e.repeat) this.pressedQueue.push(k);
      this.keys.add(k);
      this.sync();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
      this.sync();
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.sync();
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouse.inside = true;
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * canvas.width;
      const y = ((e.clientY - r.top) / r.height) * canvas.height;
      this.clickQueue.push({ x, y, button: e.button });
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  sync() {
    this.left = this.keys.has('a') || this.keys.has('arrowleft');
    this.right = this.keys.has('d') || this.keys.has('arrowright');
    this.up = this.keys.has('w') || this.keys.has('arrowup');
    this.down = this.keys.has('s') || this.keys.has('arrowdown');
  }

  // Fresh key presses since the last frame, consumed once.
  consumePressed() {
    const out = this.pressedQueue;
    this.pressedQueue = [];
    return out;
  }

  consumeClicks() {
    const out = this.clickQueue;
    this.clickQueue = [];
    return out;
  }
}
