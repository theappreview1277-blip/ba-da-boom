// MIDI clock (step F): follow another program's or device's clock, and send our own.
//
// MIDI clock is 24 pulses (0xF8) per quarter note, with Start (0xFA), Continue (0xFB),
// Stop (0xFC) and Song Position Pointer (0xF2, in 16th notes). One bar of Ba-da-boom
// (one Strudel cycle) is four quarter notes, so 96 pulses.

export const PULSES_PER_BAR = 96;
export const CLOCK = 0xf8, START = 0xfa, CONTINUE = 0xfb, STOP = 0xfc, SONG_POSITION = 0xf2;

/** A MIDI message is a clock message (pulse, start, continue, stop or song position). */
export const isClockMessage = (data: ArrayLike<number>) => data.length > 0 && [CLOCK, START, CONTINUE, STOP, SONG_POSITION].includes(data[0]);

export type ClockEvent =
  | { type: 'start'; bar: number }
  | { type: 'stop' }
  | { type: 'tempo'; bpm: number }
  /** A pulse while running: where the clock says the music is (in bars from the start), and when (performance.now() ms). */
  | { type: 'pulse'; bar: number; time: number };

/**
 * Reads incoming clock messages. Tempo comes from the time between pulses (averaged over
 * the last two beats, so jitter in the timestamps doesn't wobble it); Start and Continue
 * start counting bars, Stop ends it.
 */
export class ClockFollower {
  private times: number[] = [];
  private running = false;
  /** Pulses since Start (or from the song position on Continue). */
  private pulses = 0;
  /** The last Song Position Pointer, in 16th notes. */
  private position = 0;
  private lastBpm = 0;
  /** Set when the clock has gone quiet (no pulse for a while): the tempo is measured afresh. */
  private lastPulseAt = -Infinity;

  get bpm() {
    return this.lastBpm;
  }
  get isRunning() {
    return this.running;
  }

  message(data: ArrayLike<number>, time: number): ClockEvent[] {
    const out: ClockEvent[] = [];
    switch (data[0]) {
      case CLOCK: {
        if (time - this.lastPulseAt > 1000) this.times = [];
        this.lastPulseAt = time;
        this.times.push(time);
        if (this.times.length > 49) this.times.shift();
        if (this.running) {
          out.push({ type: 'pulse', bar: this.pulses / PULSES_PER_BAR, time });
          this.pulses++;
        }
        const n = this.times.length;
        if (n >= 13) {
          const msPerPulse = (this.times[n - 1] - this.times[0]) / (n - 1);
          const bpm = Math.round((60000 / (msPerPulse * 24)) * 100) / 100;
          if (bpm >= 20 && bpm <= 300 && Math.abs(bpm - this.lastBpm) >= 0.05) {
            this.lastBpm = bpm;
            out.push({ type: 'tempo', bpm });
          }
        }
        break;
      }
      case START:
        this.running = true;
        this.pulses = 0;
        this.position = 0;
        out.push({ type: 'start', bar: 0 });
        break;
      case CONTINUE:
        this.running = true;
        this.pulses = this.position * 6;
        out.push({ type: 'start', bar: this.pulses / PULSES_PER_BAR });
        break;
      case STOP:
        if (this.running) out.push({ type: 'stop' });
        this.running = false;
        break;
      case SONG_POSITION:
        if (data.length >= 3) this.position = (data[1] & 0x7f) | ((data[2] & 0x7f) << 7);
        break;
    }
    return out;
  }

  reset() {
    this.times = [];
    this.running = false;
    this.pulses = 0;
    this.lastBpm = 0;
  }
}

/**
 * How much faster or slower than the clock's tempo to play, to close a gap between where the
 * clock says the music is and where ours is (both in bars, at the same moment). The gap is
 * closed over about a second, and never faster than ±8% of the tempo, so it isn't heard as a
 * jump; a gap of a few milliseconds is left alone.
 */
export function catchUpRate(clockBar: number, ourBar: number, barsPerSecond: number): number {
  const gapSeconds = (clockBar - ourBar) / barsPerSecond;
  if (Math.abs(gapSeconds) < 0.002) return 1;
  return 1 + Math.max(-0.08, Math.min(0.08, gapSeconds));
}

/** What a clock sender needs from the player. */
export interface ClockSource {
  readonly isPlaying: boolean;
  /** When (performance.now() ms) the music at this bar reaches the speakers, or null when stopped. */
  timeOfBar(bar: number): number | null;
}

export interface ClockPort {
  send(data: number[], timestamp?: number): void;
}

/**
 * Sends our clock out: Start when playback starts, 96 pulses a bar, each stamped with the
 * time its moment reaches the speakers, and Stop when playback stops. Call tick() often
 * (every 10–25 ms); it sends the pulses due in the next `ahead` ms.
 */
export class ClockSender {
  private next = -1;
  constructor(
    private source: ClockSource,
    private port: ClockPort,
    private now: () => number = () => performance.now(),
    private ahead = 100,
  ) {}

  tick() {
    const playing = this.source.isPlaying;
    if (!playing) {
      if (this.next >= 0) this.port.send([STOP]);
      this.next = -1;
      return;
    }
    const limit = this.now() + this.ahead;
    if (this.next < 0) {
      const t0 = this.source.timeOfBar(0);
      if (t0 === null) return;
      this.port.send([START], Math.max(0, t0 - 1));
      this.next = 0;
    }
    for (let guard = 0; guard < 200; guard++) {
      const t = this.source.timeOfBar(this.next / PULSES_PER_BAR);
      if (t === null || t > limit) break;
      this.port.send([CLOCK], t);
      this.next++;
    }
  }

  /** Playback stopped elsewhere or the port is being let go: send Stop if running. */
  close() {
    if (this.next >= 0) this.port.send([STOP]);
    this.next = -1;
  }
}
