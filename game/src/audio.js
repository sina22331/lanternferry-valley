// Procedural WebAudio: a slow pentatonic music-box loop, river noise and
// interaction chimes. Everything is synthesised — no audio files, no
// network. Starts only after the first user gesture; safe if blocked.

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]; // C major pentatonic-ish
const MELODY = [4, -1, 5, 4, 2, -1, 3, 2, 0, -1, 2, 3, 4, -1, -1, -1,
                5, -1, 4, 3, 2, -1, 1, 2, 3, -1, 2, 1, 0, -1, -1, -1];

export class ValleyAudio {
  #seed = 0x1a2b3c4d;
  #noise() {  // tiny seeded generator: even the river noise is deterministic
    this.#seed = (Math.imul(this.#seed, 1664525) + 1013904223) >>> 0;
    return this.#seed / 4294967296;
  }
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.step = 0;
    this.timer = null;
  }

  start() {
    if (this.ctx || this.muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.#riverNoise();
      const tick = () => {
        if (!this.ctx) return;
        this.#playStep();
        this.timer = setTimeout(tick, 460);
      };
      tick();
    } catch { this.ctx = null; }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  #riverNoise() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {           // pink-ish filtered noise
      const white = this.#noise() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0.05;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  #note(freq, when, dur, vol, type = 'sine') {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain).connect(this.master);
    osc.start(when); osc.stop(when + dur + 0.05);
  }

  #playStep() {
    const idx = MELODY[this.step % MELODY.length];
    const now = this.ctx.currentTime;
    if (idx >= 0) {
      this.#note(SCALE[idx], now, 1.4, 0.10);
      this.#note(SCALE[idx] * 2, now, 0.7, 0.025);       // music-box shimmer
    }
    if (this.step % 8 === 0) this.#note(SCALE[0] / 2, now, 3.2, 0.07, 'triangle');
    if (this.step % 16 === 8) this.#note(SCALE[3] / 2, now, 3.2, 0.05, 'triangle');
    this.step++;
  }

  chime(kind = 'talk') {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const seq = {
      talk: [4, 5], quest: [2, 4, 5, 7], coin: [7, 7], light: [0, 2, 4, 5, 7],
      splash: [1], error: [1, 0], ferry: [3, 2, 3],
    }[kind] || [4];
    seq.forEach((n, i) => this.#note(SCALE[n % SCALE.length] * (kind === 'coin' ? 2 : 1),
      now + i * 0.09, 0.9, 0.09));
  }
}
