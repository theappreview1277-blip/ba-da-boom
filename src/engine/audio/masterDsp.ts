// The master bus arithmetic: sidechain pump, three-band EQ and compressor (see MasterFx in
// types.ts). It runs in the app inside an AudioWorklet (masterFx.ts) and is mirrored line for
// line by the plugin's plugin/core/master_fx.h, so both sound the same.
//
// This function is turned into worklet source with Function.prototype.toString, so it must
// stay self-contained: no imports, no helpers outside it, only Math.
//
// Per sample, in doubles:
//   pump:  key = max(|keyL|, |keyR|); env jumps up to key and falls with the release time;
//          rest = (mix - key) * (1 - depth * min(1, env / 0.25)) + key
//   EQ:    RBJ cookbook low shelf (120 Hz, S = 1), peaking (1 kHz, Q = 0.8), high shelf
//          (8 kHz, S = 1), direct form I; a band at 0 dB is skipped.
//   comp:  stereo-linked peak detector in dB, 6 dB soft knee, gain reduction smoothed with
//          one-pole attack/release, then makeup gain.

import type { MasterFx } from '../../model/types';

export interface MasterDspParams {
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  compThreshold: number;
  compRatio: number;
  compAttack: number;
  compRelease: number;
  compMakeup: number;
  /** Whether the key input is used (a pump track is set). */
  pump: boolean;
  pumpDepth: number;
  pumpRelease: number;
}

export interface MasterDsp {
  set(p: MasterDspParams): void;
  /** In place on l/r; keyL/keyR are the pump track's own sound (already inside l/r), or null. */
  process(l: Float32Array, r: Float32Array, keyL: Float32Array | null, keyR: Float32Array | null, n: number): void;
  /** The compressor's gain reduction now, in dB (0 or more). */
  reduction(): number;
}

export function createMasterDsp(sampleRate: number): MasterDsp {
  const KNEE = 6;
  const PUMP_FULL = 0.25;
  // One biquad per band and channel: coefficients b0 b1 b2 a1 a2 (normalised), state x1 x2 y1 y2.
  const bands = [0, 1, 2].map(() => ({ on: false, c: [1, 0, 0, 0, 0], s: [new Float64Array(4), new Float64Array(4)] }));
  let p: MasterDspParams = {
    eqLow: 0, eqMid: 0, eqHigh: 0, compThreshold: 0, compRatio: 4, compAttack: 10, compRelease: 150, compMakeup: 0,
    pump: false, pumpDepth: 0, pumpRelease: 200,
  };
  let env = 0; // compressor gain reduction, dB
  let pumpEnv = 0;
  let attackCoef = 0, releaseCoef = 0, pumpCoef = 0, makeup = 1;

  const shelf = (gain: number, freq: number, high: boolean): number[] => {
    const A = Math.pow(10, gain / 40);
    const w0 = (2 * Math.PI * freq) / sampleRate;
    const cos = Math.cos(w0);
    const alpha = (Math.sin(w0) / 2) * Math.SQRT2;
    const sq = 2 * Math.sqrt(A) * alpha;
    let b0, b1, b2, a0, a1, a2;
    if (!high) {
      b0 = A * (A + 1 - (A - 1) * cos + sq);
      b1 = 2 * A * (A - 1 - (A + 1) * cos);
      b2 = A * (A + 1 - (A - 1) * cos - sq);
      a0 = A + 1 + (A - 1) * cos + sq;
      a1 = -2 * (A - 1 + (A + 1) * cos);
      a2 = A + 1 + (A - 1) * cos - sq;
    } else {
      b0 = A * (A + 1 + (A - 1) * cos + sq);
      b1 = -2 * A * (A - 1 + (A + 1) * cos);
      b2 = A * (A + 1 + (A - 1) * cos - sq);
      a0 = A + 1 - (A - 1) * cos + sq;
      a1 = 2 * (A - 1 - (A + 1) * cos);
      a2 = A + 1 - (A - 1) * cos - sq;
    }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  };
  const peaking = (gain: number, freq: number, q: number): number[] => {
    const A = Math.pow(10, gain / 40);
    const w0 = (2 * Math.PI * freq) / sampleRate;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * q);
    const a0 = 1 + alpha / A;
    return [(1 + alpha * A) / a0, (-2 * cos) / a0, (1 - alpha * A) / a0, (-2 * cos) / a0, (1 - alpha / A) / a0];
  };
  const coef = (ms: number) => Math.exp(-1 / ((ms / 1000) * sampleRate));

  return {
    set(next) {
      p = next;
      const gains = [p.eqLow, p.eqMid, p.eqHigh];
      const coefs = [shelf(p.eqLow, 120, false), peaking(p.eqMid, 1000, 0.8), shelf(p.eqHigh, 8000, true)];
      for (let b = 0; b < 3; b++) {
        const was = bands[b].on;
        bands[b].on = gains[b] !== 0;
        bands[b].c = coefs[b];
        // A band that comes back on starts from silence, as the plugin's does.
        if (!was && bands[b].on) for (const s of bands[b].s) s.fill(0);
      }
      attackCoef = coef(p.compAttack);
      releaseCoef = coef(p.compRelease);
      pumpCoef = coef(p.pumpRelease);
      makeup = Math.pow(10, p.compMakeup / 20);
      if (!(p.compThreshold < 0)) env = 0;
      if (!p.pump) pumpEnv = 0;
    },
    process(l, r, keyL, keyR, n) {
      const comp = p.compThreshold < 0;
      const pump = p.pump && keyL !== null && keyR !== null && p.pumpDepth > 0;
      const slope = 1 - 1 / p.compRatio;
      for (let i = 0; i < n; i++) {
        let x0 = l[i], x1 = r[i];
        if (pump) {
          const k0 = keyL![i], k1 = keyR![i];
          const k = Math.max(Math.abs(k0), Math.abs(k1));
          pumpEnv = k > pumpEnv ? k : pumpEnv * pumpCoef;
          const g = 1 - p.pumpDepth * Math.min(1, pumpEnv / PUMP_FULL);
          x0 = (x0 - k0) * g + k0;
          x1 = (x1 - k1) * g + k1;
        }
        for (let b = 0; b < 3; b++) {
          const band = bands[b];
          if (!band.on) continue;
          const c = band.c;
          const s0 = band.s[0], s1 = band.s[1];
          const y0 = c[0] * x0 + c[1] * s0[0] + c[2] * s0[1] - c[3] * s0[2] - c[4] * s0[3];
          s0[1] = s0[0]; s0[0] = x0; s0[3] = s0[2]; s0[2] = y0;
          const y1 = c[0] * x1 + c[1] * s1[0] + c[2] * s1[1] - c[3] * s1[2] - c[4] * s1[3];
          s1[1] = s1[0]; s1[0] = x1; s1[3] = s1[2]; s1[2] = y1;
          x0 = y0;
          x1 = y1;
        }
        if (comp) {
          const peak = Math.max(Math.abs(x0), Math.abs(x1));
          const over = 20 * Math.log10(Math.max(peak, 1e-9)) - p.compThreshold;
          const gr = 2 * over < -KNEE ? 0 : 2 * Math.abs(over) <= KNEE ? (slope * (over + KNEE / 2) * (over + KNEE / 2)) / (2 * KNEE) : slope * over;
          env = gr > env ? attackCoef * env + (1 - attackCoef) * gr : releaseCoef * env + (1 - releaseCoef) * gr;
          const g = Math.pow(10, -env / 20) * makeup;
          x0 *= g;
          x1 *= g;
        } else if (makeup !== 1) {
          x0 *= makeup;
          x1 *= makeup;
        }
        l[i] = x0;
        r[i] = x1;
      }
    },
    reduction: () => env,
  };
}

/** The worklet's parameters for a project's master settings. */
export function masterDspParams(m: MasterFx): MasterDspParams {
  return {
    eqLow: m.eqLow,
    eqMid: m.eqMid,
    eqHigh: m.eqHigh,
    compThreshold: m.compThreshold,
    compRatio: m.compRatio,
    compAttack: m.compAttack,
    compRelease: m.compRelease,
    compMakeup: m.compMakeup,
    pump: m.pumpTrack !== null && m.pumpDepth > 0,
    pumpDepth: m.pumpDepth,
    pumpRelease: m.pumpRelease,
  };
}
