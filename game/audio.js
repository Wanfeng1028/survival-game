// Sound for Emberwild, synthesized live with WebAudio: no audio files, no
// network. Every effect is a few oscillators or a burst of filtered noise.
// The context only starts after the first user gesture, so it never autoplay-blocks.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      return true;
    } catch {
      return false;
    }
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ensure() || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; a failure must never break the game.
    }
  }

  noise(dur, vol, freq) {
    if (!this.ensure() || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f).connect(g).connect(this.ctx.destination);
      src.start(t0);
    } catch {
      // Sound is garnish; a failure must never break the game.
    }
  }

  click() { this.tone(660, 0.06, 'sine', 0.12); }
  chop(kind) {
    this.noise(0.09, 0.25, kind === 'rock' ? 900 : 500);
    this.tone(kind === 'rock' ? 140 : 90, 0.08, 'triangle', 0.2, 60);
  }
  hit() { this.noise(0.12, 0.3, 1400); this.tone(220, 0.1, 'square', 0.12, 110); }
  pickup() { this.tone(520, 0.09, 'sine', 0.16, 880); }
  craft() { this.tone(392, 0.12, 'sine', 0.16); setTimeout(() => this.tone(587, 0.16, 'sine', 0.16), 90); }
  eat() { this.noise(0.12, 0.2, 700); setTimeout(() => this.noise(0.1, 0.18, 600), 110); }
  hurt() { this.tone(160, 0.22, 'sawtooth', 0.25, 60); this.noise(0.15, 0.2, 400); }
  growl() { this.tone(70, 0.7, 'sawtooth', 0.14, 48); }
  dawn() { this.tone(262, 0.25, 'sine', 0.14); setTimeout(() => this.tone(392, 0.3, 'sine', 0.14), 140); }
  dusk() { this.tone(392, 0.25, 'sine', 0.12, 262); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'sine', 0.16), i * 130)); }
  lose() { [330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.16), i * 160)); }
}
