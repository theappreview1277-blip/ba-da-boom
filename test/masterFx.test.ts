import { describe, expect, it } from 'vitest';
import { newProject } from '../src/model/defaults';
import { setMasterFx } from '../src/model/ops';
import { parseProject, readMasterFx, serializeProject } from '../src/model/serialize';
import { createMasterDsp, masterDspParams } from '../src/engine/audio/masterDsp';
import { defaultMasterFx, masterFxActive, type MasterFx } from '../src/model/types';

const SR = 44100;
const sine = (hz: number, n: number, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));
const rms = (x: Float32Array, from = 0) => {
  let e = 0;
  for (let i = from; i < x.length; i++) e += x[i] * x[i];
  return Math.sqrt(e / (x.length - from));
};
const run = (m: Partial<MasterFx>, l: Float32Array, key?: Float32Array) => {
  const dsp = createMasterDsp(SR);
  dsp.set(masterDspParams({ ...defaultMasterFx(), ...m }));
  const a = l.slice(), b = l.slice();
  dsp.process(a, b, key ?? null, key ?? null, a.length);
  return { a, b, dsp };
};

describe('master bus DSP', () => {
  it('neutral settings pass the sound through untouched', () => {
    const x = sine(440, 4096);
    const { a, b } = run({}, x);
    expect(a).toEqual(x);
    expect(b).toEqual(x);
  });
  it('EQ bands boost and cut their own range', () => {
    const n = SR / 2;
    const ratio = (m: Partial<MasterFx>, hz: number) => rms(run(m, sine(hz, n)).a, n / 2) / rms(sine(hz, n), n / 2);
    expect(ratio({ eqLow: 12 }, 50)).toBeGreaterThan(3.5); // ~+12 dB
    expect(ratio({ eqLow: 12 }, 5000)).toBeLessThan(1.1);
    expect(ratio({ eqMid: -12 }, 1000)).toBeLessThan(0.3);
    expect(ratio({ eqHigh: -12 }, 15000)).toBeLessThan(0.35);
    expect(ratio({ eqHigh: -12 }, 100)).toBeGreaterThan(0.95);
  });
  it('the compressor turns loud sound down by about (1 - 1/ratio) of the overshoot', () => {
    const n = SR;
    const { a, dsp } = run({ compThreshold: -20, compRatio: 4, compAttack: 1, compRelease: 50 }, sine(200, n, 1));
    // 0 dBFS peaks, 20 dB over: 15 dB of reduction expected.
    expect(dsp.reduction()).toBeGreaterThan(12);
    expect(dsp.reduction()).toBeLessThan(16);
    expect(rms(a, n / 2)).toBeLessThan(rms(sine(200, n, 1), n / 2) * 0.25);
  });
  it('quiet sound under the threshold is left alone (no makeup)', () => {
    const { a, dsp } = run({ compThreshold: -6 }, sine(200, 8192, 0.1));
    expect(dsp.reduction()).toBe(0);
    expect(a).toEqual(sine(200, 8192, 0.1));
  });
  it('the pump ducks everything but the key track, then lets go', () => {
    const n = SR;
    const key = new Float32Array(n);
    for (let i = 0; i < 2000; i++) key[i] = Math.sin(i / 10); // a kick in the first 45 ms
    const rest = sine(3000, n, 0.2);
    const mix = rest.map((v, i) => v + key[i]);
    const { a } = run({ pumpTrack: 't1', pumpDepth: 1, pumpRelease: 100 }, mix, key);
    // Right after the kick the rest is almost gone; the key itself is untouched.
    const dry = (from: number, to: number) => rms(a.slice(from, to).map((v, i) => v - key[from + i]));
    expect(dry(2000, 2500)).toBeLessThan(0.02);
    expect(dry(n - 4000, n)).toBeGreaterThan(0.13);
  });
  it('a band switched off and on again starts from silence', () => {
    const dsp = createMasterDsp(SR);
    const p = masterDspParams({ ...defaultMasterFx(), eqLow: 6 });
    dsp.set(p);
    const x = sine(100, 1024);
    dsp.process(x.slice(), x.slice(), null, null, 1024);
    dsp.set(masterDspParams(defaultMasterFx()));
    dsp.set(p);
    const a = x.slice(), b = x.slice();
    dsp.process(a, b, null, null, 1024);
    const fresh = run({ eqLow: 6 }, x).a;
    expect(a).toEqual(fresh);
  });
});

describe('master settings in project files', () => {
  it('a new project has none, and neutral settings are left out', () => {
    const p = newProject();
    expect(p.master).toBeUndefined();
    expect(serializeProject({ ...p, master: defaultMasterFx() })).not.toContain('"master"');
    expect(masterFxActive(defaultMasterFx())).toBe(false);
  });
  it('round-trips and clamps', () => {
    let p = newProject();
    p = setMasterFx(p, { eqLow: 4, compThreshold: -18, pumpTrack: p.tracks[0].id });
    expect(parseProject(serializeProject(p))).toEqual(p);
    const m = readMasterFx({ eqLow: 99, eqHigh: -99, compThreshold: -80, compRatio: 0, compAttack: 'x', pumpTrack: 'nope', pumpDepth: 5 }, new Set(['t1']))!;
    expect(m).toMatchObject({ eqLow: 12, eqHigh: -12, compThreshold: -40, compRatio: 1.5, compAttack: 10, pumpTrack: null, pumpDepth: 1 });
  });
  it('a pump on a deleted track is dropped', () => {
    expect(readMasterFx({ pumpTrack: 'gone' }, new Set(['t1']))).toBeUndefined();
  });
});
