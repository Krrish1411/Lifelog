import { describe, expect, it } from 'vitest';
import { AmbientSoundEngine, fillBrownNoise, fillPinkNoise } from '../ambientSynth';

describe('ambientSynth', () => {
  it('generates bounded non-silent brown noise samples', () => {
    const buf = new Float32Array(2048);
    fillBrownNoise(buf);
    let maxAbs = 0;
    for (let i = 0; i < buf.length; i++) {
      expect(Number.isFinite(buf[i])).toBe(true);
      expect(buf[i]).toBeGreaterThanOrEqual(-1);
      expect(buf[i]).toBeLessThanOrEqual(1);
      maxAbs = Math.max(maxAbs, Math.abs(buf[i]));
    }
    expect(maxAbs).toBeGreaterThan(0);
  });

  it('generates bounded non-silent pink noise samples', () => {
    const buf = new Float32Array(2048);
    fillPinkNoise(buf);
    let maxAbs = 0;
    for (let i = 0; i < buf.length; i++) {
      expect(Number.isFinite(buf[i])).toBe(true);
      expect(buf[i]).toBeGreaterThanOrEqual(-1);
      expect(buf[i]).toBeLessThanOrEqual(1);
      maxAbs = Math.max(maxAbs, Math.abs(buf[i]));
    }
    expect(maxAbs).toBeGreaterThan(0);
  });

  it('safely clamps volume and handles missing AudioContext without throwing', () => {
    const engine = new AmbientSoundEngine();
    engine.setVolume(2);
    expect(engine.getVolume()).toBe(1);
    engine.setVolume(-0.5);
    expect(engine.getVolume()).toBe(0);

    expect(() => engine.start('brown_noise')).not.toThrow();
    expect(engine.getSound()).toBe('brown_noise');
    expect(() => engine.playCompletionChime()).not.toThrow();
    expect(() => engine.stop()).not.toThrow();
    expect(engine.getSound()).toBe('off');
    expect(() => engine.dispose()).not.toThrow();
  });
});
