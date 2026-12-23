export type AmbientSoundType = 'off' | 'brown_noise' | 'pink_noise' | 'soft_rain' | 'tick';

/** Fills a Float32Array with brown noise via leaky integrator. */
export function fillBrownNoise(data: Float32Array): void {
  let lastOut = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.02 * white) / 1.02;
    data[i] = Math.max(-1, Math.min(1, lastOut * 3.5));
  }
}

/** Fills a Float32Array with pink noise using Paul Kellet's 7-stage filter. */
export function fillPinkNoise(data: Float32Array): void {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, sample));
  }
}

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * 100% offline procedural Web Audio ambient synthesizer (0 KB bundled audio).
 * Supports brown_noise, pink_noise, soft_rain, subtle 1 Hz tick, and C5->G5 chime.
 */
export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private tickInterval: number | null = null;
  private currentSound: AmbientSoundType = 'off';
  private volume = 0.4;

  private ensureContext(): AudioContext | null {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private clearActiveNodes(): void {
    if (this.tickInterval !== null) {
      window.clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeNodes = [];
  }

  getSound(): AmbientSoundType {
    return this.currentSound;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.ctx && this.masterGain && this.currentSound !== 'off') {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.08);
    }
  }

  start(sound: AmbientSoundType): void {
    this.currentSound = sound;
    if (sound === 'off') {
      this.stop();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.clearActiveNodes();

    if (sound === 'tick') {
      const triggerTick = () => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const t = this.ctx.currentTime;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.18, t + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.05);
      };
      triggerTick();
      this.tickInterval = window.setInterval(triggerTick, 1000);
    } else {
      const sampleRate = ctx.sampleRate || 44100;
      const buffer = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buffer.getChannelData(0);
      if (sound === 'brown_noise') {
        fillBrownNoise(data);
      } else {
        fillPinkNoise(data);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      if (sound === 'soft_rain') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, ctx.currentTime);
        filter.Q.setValueAtTime(0.7, ctx.currentTime);

        const modGain = ctx.createGain();
        modGain.gain.setValueAtTime(0.75, ctx.currentTime);

        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.18, ctx.currentTime);
        lfoDepth.gain.setValueAtTime(0.22, ctx.currentTime);

        lfo.connect(lfoDepth);
        lfoDepth.connect(modGain.gain);
        source.connect(filter);
        filter.connect(modGain);
        modGain.connect(this.masterGain);

        source.start();
        lfo.start();
        this.activeNodes.push(source, filter, modGain, lfo, lfoDepth);
      } else {
        source.connect(this.masterGain);
        source.start();
        this.activeNodes.push(source);
      }
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.25);
  }

  stop(): void {
    this.currentSound = 'off';
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) {
      this.clearActiveNodes();
      return;
    }
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.15);
    window.setTimeout(() => {
      if (this.currentSound === 'off') {
        this.clearActiveNodes();
        if (this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend();
        }
      }
    }, 180);
  }

  dispose(): void {
    this.currentSound = 'off';
    this.clearActiveNodes();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.masterGain = null;
  }

  /** Plays a gentle C5 -> G5 harmonic sine chime (600ms exponential decay). */
  playCompletionChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes: [number, number][] = [
      [523.25, 0],
      [783.99, 0.16],
    ];
    for (const [freq, offset] of notes) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t = ctx.currentTime + offset;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(Math.max(0.12, this.volume * 0.45), t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.62);
    }
  }
}

export const ambientSynth = new AmbientSoundEngine();
