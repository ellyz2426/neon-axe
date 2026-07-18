import {
  createSystem,
} from '@iwsdk/core';

export class AudioSystem extends createSystem({}) {

  private initialized = false;
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  init() {

  }

  private ensureAudio() {
    if (this.initialized) return;
    this.initialized = true;

    try {
      this.audioCtx = new AudioContext();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = 0.7;
      this.masterGain.connect(this.audioCtx.destination);

      // Ambient drone
      this.droneOsc = this.audioCtx.createOscillator();
      this.droneOsc.type = 'sine';
      this.droneOsc.frequency.value = 55;
      this.droneGain = this.audioCtx.createGain();
      this.droneGain.gain.value = 0.04;
      this.droneOsc.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);
      this.droneOsc.start();

      // Second drone for texture
      const drone2 = this.audioCtx.createOscillator();
      drone2.type = 'triangle';
      drone2.frequency.value = 82.5;
      const drone2Gain = this.audioCtx.createGain();
      drone2Gain.gain.value = 0.02;
      drone2.connect(drone2Gain);
      drone2Gain.connect(this.masterGain);
      drone2.start();
    } catch {}
  }

  playThrow() {
    this.ensureAudio();
    if (!this.audioCtx || !this.masterGain) return;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    // Whoosh sound
    const noise = ctx.createBufferSource();
    const bufSize = ctx.sampleRate * 0.3;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }
    noise.buffer = buf;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 800;
    bandpass.Q.value = 2;

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0, now);
    envGain.gain.linearRampToValueAtTime(0.3, now + 0.05);
    envGain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

    noise.connect(bandpass);
    bandpass.connect(envGain);
    envGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.3);
  }

  playHit(ring: string) {
    this.ensureAudio();
    if (!this.audioCtx || !this.masterGain) return;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    // Impact thud
    const osc = ctx.createOscillator();
    osc.type = 'sine';

    const freqMap: Record<string, number> = {
      bullseye: 880,
      inner: 660,
      double: 550,
      outer: 440,
    };
    osc.frequency.value = freqMap[ring] || 440;

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.4, now);
    envGain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

    osc.connect(envGain);
    envGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.35);

    // Wood thunk
    const thunk = ctx.createOscillator();
    thunk.type = 'square';
    thunk.frequency.value = 120;
    const thunkGain = ctx.createGain();
    thunkGain.gain.setValueAtTime(0.15, now);
    thunkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thunk.connect(thunkGain);
    thunkGain.connect(this.masterGain);
    thunk.start(now);
    thunk.stop(now + 0.12);

    // Bullseye gets extra chime
    if (ring === 'bullseye') {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(1320, now + 0.05);
      chime.frequency.linearRampToValueAtTime(1760, now + 0.15);
      const chimeGain = ctx.createGain();
      chimeGain.gain.setValueAtTime(0.2, now + 0.05);
      chimeGain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
      chime.connect(chimeGain);
      chimeGain.connect(this.masterGain);
      chime.start(now + 0.05);
      chime.stop(now + 0.55);
    }
  }

  playMiss() {
    this.ensureAudio();
    if (!this.audioCtx || !this.masterGain) return;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.linearRampToValueAtTime(80, now + 0.3);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.15, now);
    envGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(envGain);
    envGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  playClick() {
    this.ensureAudio();
    if (!this.audioCtx || !this.masterGain) return;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 1000;

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.15, now);
    envGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(envGain);
    envGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  setVolume(vol: number) {
    if (this.masterGain) {
      this.masterGain.gain.value = vol;
    }
  }

  update() {}
}
