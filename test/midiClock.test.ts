import { describe, expect, it } from 'vitest';
import { catchUpRate, ClockFollower, ClockSender, CLOCK, CONTINUE, PULSES_PER_BAR, SONG_POSITION, START, STOP } from '../src/engine/midiClock';

const pulseMs = (bpm: number) => 60000 / bpm / 24;

describe('following a MIDI clock', () => {
  it('measures the tempo from the pulses, steadily despite jitter', () => {
    const f = new ClockFollower();
    let seed = 1;
    const jitter = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2; // ±1 ms
    const tempos: number[] = [];
    for (let i = 0; i < 24 * 8; i++) for (const e of f.message([CLOCK], i * pulseMs(128) + jitter())) if (e.type === 'tempo') tempos.push(e.bpm);
    expect(f.bpm).toBeGreaterThan(127.5);
    expect(f.bpm).toBeLessThan(128.5);
    // Settled after two beats: later readings stay within a quarter BPM.
    expect(Math.max(...tempos.slice(-5)) - Math.min(...tempos.slice(-5))).toBeLessThan(0.5);
  });
  it('starts, counts bars and stops', () => {
    const f = new ClockFollower();
    const events = [...f.message([START], 0)];
    for (let i = 0; i < 97; i++) events.push(...f.message([CLOCK], i * pulseMs(120)));
    events.push(...f.message([STOP], 2100));
    expect(events[0]).toEqual({ type: 'start', bar: 0 });
    const pulses = events.filter((e) => e.type === 'pulse') as { bar: number }[];
    expect(pulses).toHaveLength(97);
    expect(pulses[0].bar).toBe(0);
    expect(pulses[96].bar).toBe(1);
    expect(events.at(-1)).toEqual({ type: 'stop' });
    expect(f.message([STOP], 2200)).toEqual([]);
  });
  it('continues from the song position', () => {
    const f = new ClockFollower();
    f.message([SONG_POSITION, 32, 0], 0); // 32 sixteenths = 2 bars
    expect(f.message([CONTINUE], 1)).toEqual([{ type: 'start', bar: 2 }]);
  });
  it('a clock that stops and starts again is measured afresh', () => {
    const f = new ClockFollower();
    for (let i = 0; i < 48; i++) f.message([CLOCK], i * pulseMs(100));
    expect(Math.round(f.bpm)).toBe(100);
    const t0 = 60000;
    for (let i = 0; i < 48; i++) f.message([CLOCK], t0 + i * pulseMs(140));
    expect(Math.round(f.bpm)).toBe(140);
  });
  it('catches up gently', () => {
    expect(catchUpRate(1, 1, 0.5)).toBe(1);
    expect(catchUpRate(1.01, 1, 0.5)).toBeCloseTo(1.02);
    expect(catchUpRate(2, 1, 0.5)).toBe(1.08);
    expect(catchUpRate(0, 1, 0.5)).toBe(0.92);
  });
});

describe('sending our MIDI clock', () => {
  it('sends Start, 96 pulses a bar stamped when they are heard, then Stop', () => {
    let now = 1000;
    let playing = false;
    const sent: [number, number | undefined][] = [];
    const startAt = 1100;
    const msPerBar = 2000; // 120 BPM
    const sender = new ClockSender(
      { get isPlaying() { return playing; }, timeOfBar: (bar) => (playing ? startAt + bar * msPerBar : null) },
      { send: (d, ts) => sent.push([d[0], ts]) },
      () => now,
      100,
    );
    sender.tick();
    expect(sent).toEqual([]);
    playing = true;
    for (; now < 1000 + 2000; now += 15) sender.tick();
    expect(sent[0][0]).toBe(START);
    const pulses = sent.filter(([b]) => b === CLOCK).map(([, ts]) => ts!);
    expect(pulses[0]).toBe(startAt);
    // Every pulse is sent before it is due, and evenly spaced.
    for (let i = 1; i < pulses.length; i++) expect(pulses[i] - pulses[i - 1]).toBeCloseTo(msPerBar / PULSES_PER_BAR, 6);
    expect(pulses.at(-1)!).toBeLessThanOrEqual(now + 100);
    playing = false;
    sender.tick();
    expect(sent.at(-1)).toEqual([STOP, undefined]);
    sender.tick();
    expect(sent.filter(([b]) => b === STOP)).toHaveLength(1);
  });
});
