// Ambient soundscape synthesised with Web Audio — no audio files needed.
// Wind and rain are filtered noise, cicadas an amplitude-modulated buzz,
// birds short frequency sweeps scheduled at random.

export class Ambience {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.levels = { wind: 0, birds: 0, cicada: 0, rain: 0 };
    this.birdTimer = null;
  }

  get supported() {
    return Boolean(window.AudioContext || window.webkitAudioContext);
  }

  setLevels(levels) {
    this.levels = levels;
    this.#applyLevels();
  }

  async setEnabled(on) {
    this.enabled = on;
    if (on) {
      this.#ensure();
      await this.ctx.resume();
      this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.4);
      this.#applyLevels();
      this.#scheduleBirds();
    } else if (this.ctx) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      clearTimeout(this.birdTimer);
    }
  }

  chime() {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.01;
    [1318.5, 1975.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = t0 + i * 0.07;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.05, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(start);
      osc.stop(start + 0.75);
    });
  }

  #ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const loop = () => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.start();
      return src;
    };

    // Wind: low-passed noise whose cutoff drifts slowly, like gusts.
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    const gust = ctx.createOscillator();
    const gustDepth = ctx.createGain();
    gust.frequency.value = 0.07;
    gustDepth.gain.value = 200;
    gust.connect(gustDepth).connect(windFilter.frequency);
    gust.start();
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    loop().connect(windFilter).connect(this.windGain).connect(this.master);

    // Rain: band-limited hiss.
    const rainHigh = ctx.createBiquadFilter();
    rainHigh.type = 'highpass';
    rainHigh.frequency.value = 900;
    const rainLow = ctx.createBiquadFilter();
    rainLow.type = 'lowpass';
    rainLow.frequency.value = 7000;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    loop().connect(rainHigh).connect(rainLow).connect(this.rainGain).connect(this.master);

    // Cicadas: a narrow buzz pulsing ~38 times a second, swelling slowly.
    const buzz = ctx.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.value = 4300;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 4300;
    band.Q.value = 8;
    const pulse = ctx.createGain();
    pulse.gain.value = 0.5;
    const pulseLfo = ctx.createOscillator();
    const pulseDepth = ctx.createGain();
    pulseLfo.frequency.value = 38;
    pulseDepth.gain.value = 0.5;
    pulseLfo.connect(pulseDepth).connect(pulse.gain);
    this.cicadaGain = ctx.createGain();
    this.cicadaGain.gain.value = 0;
    buzz.connect(band).connect(pulse).connect(this.cicadaGain).connect(this.master);
    buzz.start();
    pulseLfo.start();
  }

  #applyLevels() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(this.levels.wind * 3, now, 0.6);
    this.rainGain.gain.setTargetAtTime(this.levels.rain * 0.1, now, 0.6);
    this.cicadaGain.gain.setTargetAtTime(this.levels.cicada * 0.018, now, 0.8);
    if (this.enabled && this.levels.birds > 0 && !this.birdTimer) this.#scheduleBirds();
  }

  #scheduleBirds() {
    clearTimeout(this.birdTimer);
    this.birdTimer = null;
    if (!this.enabled || this.levels.birds <= 0) return;
    const wait = (1200 + Math.random() * 3300) / this.levels.birds;
    this.birdTimer = setTimeout(() => {
      this.#birdSong();
      this.#scheduleBirds();
    }, wait);
  }

  #birdSong() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2400 + Math.random() * 1600;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.6 - 0.8;
    const out = pan ? (pan.connect(this.master), pan) : this.master;
    let start = t0;
    for (let i = 0; i < notes; i++) {
      const dur = 0.06 + Math.random() * 0.07;
      const f0 = base * (0.9 + Math.random() * 0.25);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, start);
      osc.frequency.exponentialRampToValueAtTime(f0 * (Math.random() < 0.5 ? 1.35 : 0.72), start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.045, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + dur + 0.02);
      start += dur + 0.03 + Math.random() * 0.06;
    }
  }
}
