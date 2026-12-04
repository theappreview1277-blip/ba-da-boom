// Real-time playback: owns the AudioContext, sample loading, the Strudel
// scheduler (Cyclist), the master chain and meters.
//
// Scheduling never depends on the UI: the Cyclist queries the LiveSource
// pattern ahead of the audio clock on its own timer, and the UI only reads
// the playhead and meters on animation frames.

import { cpsFromBpm, METRONOME_ORBIT, patternFromModel, soundKey } from '../strudel/fromModel';
import { LiveSource, nextBar, nextStep } from '../strudel/liveSource';
import { songLength, songPattern, songPosition } from '../strudel/song';
import { silence, type StrudelPattern } from '../strudel/strudel';
import { currentPattern } from '../../model/ops';
import { masterFxOf, type Project, type SampleRef } from '../../model/types';
import { pumpOrbit } from './masterFx';
import { METRONOME_SAMPLES } from '../../model/factory';
import {
  Cyclist,
  getAudioContext,
  getSuperdoughAudioController,
  getTrigger,
  initAudio,
  registerSynthSounds,
  loadBuffer,
  samples,
  setAudioContext,
  superdough,
  webaudioOutput,
  type CyclistLike,
} from './superdough';
import { buildMasterChain, type MasterChain } from './master';

export type SampleStatus = 'loading' | 'ok' | 'missing';

/** Scheduler latency: time between querying a pattern and the sound starting. */
const LATENCY = 0.1;

export interface QueuedSwitch {
  patternId: string;
  atCycle: number;
}

/** Seconds between a live hit and its sound: enough that it is never dropped as late. */
const LIVE_HIT_DELAY = 0.03;

/** Effect tails (reverb, delay) die away within this after the last sound. */
const IDLE_AFTER_MS = 6000;

/** The rate the app plays, decodes and exports at. */
export const EXPORT_RATE = 44100;

export class AudioEngine {
  readonly ac: AudioContext;
  private scheduler!: CyclistLike;
  private live = new LiveSource(silence);
  private master!: MasterChain;
  private project: Project | null = null;
  private playingPatternId: string | null = null;
  private status = new Map<string, SampleStatus>();
  private urls = new Map<string, string>();
  private buffers = new Map<string, AudioBuffer>();
  private retries = 0;
  private stopping: Promise<void> | null = null;
  private trackAnalysers = new Map<number, AnalyserNode>();
  private meterBuf = new Float32Array(2048);
  private clipUntil = 0;
  queued: QueuedSwitch | null = null;
  /** Play the song arrangement instead of the current pattern (when the song is not empty). */
  songMode = false;
  /** While the song plays: the cycle it started at, and the cycle a pattern switch ends it (or Infinity). */
  private songSpan: { origin: number; until: number } | null = null;
  /** While following a MIDI clock: its tempo (instead of the project's), and how much faster or slower to play to stay in step. */
  private clock: { bpm: number; rate: number } | null = null;
  /** The Code tab's pattern while it plays instead of the grid (until a stop or a pattern switch). */
  private code: StrudelPattern | null = null;
  onSampleStatus?: (id: string, status: SampleStatus) => void;
  onError?: (message: string) => void;

  /** performance.now() of the last sound started outside playback (a pad, a preview), for the idle check. */
  lastSoundAt = 0;

  /** True while nothing plays and nothing has sounded for a few seconds, so meters can rest. */
  get idle() {
    return !this.isPlaying && performance.now() - this.lastSoundAt > IDLE_AFTER_MS;
  }

  constructor(private resolveUrl: (ref: SampleRef) => string) {
    // At the rate of the WAV export (and of the factory sounds), so sounds are decoded once at the
    // rate they are exported at, not resampled twice on a 48 kHz sound card. The system converts the
    // output to the sound card's rate.
    this.ac = new AudioContext({ latencyHint: 'interactive', sampleRate: EXPORT_RATE });
  }

  async init() {
    setAudioContext(this.ac);
    await initAudio({});
    registerSynthSounds();
    this.master = buildMasterChain(this.ac);
    this.patchOutput();
    this.scheduler = new Cyclist({
      onTrigger: getTrigger({ getTime: () => this.ac.currentTime, defaultOutput: webaudioOutput }),
      getTime: () => this.ac.currentTime,
      latency: LATENCY,
      onError: (e: unknown) => this.onError?.(String(e)),
    });
    await this.scheduler.setPattern(this.live.pattern, false);
    // Open the audio device now, not on the first press of Play: on some Windows
    // machines the audio clock takes about a second to start moving.
    void this.clockRunning();
  }

  private warming: Promise<void> | null = null;

  /** Resolves once the audio clock is actually moving (or after 3 s, whatever happens). */
  clockRunning(): Promise<void> {
    if (!this.warming) {
      this.warming = (async () => {
        if (this.ac.state !== 'running') await this.ac.resume().catch(() => {});
        const t0 = this.ac.currentTime;
        const until = performance.now() + 3000;
        while (this.ac.currentTime <= t0 && performance.now() < until) await new Promise((r) => setTimeout(r, 10));
      })();
      // A later suspend (e.g. the system audio device changed) needs a fresh check.
      this.ac.addEventListener('statechange', () => (this.warming = null), { once: true });
    }
    return this.warming;
  }

  /** Route superdough's output through our master chain. Needed again after a controller reset. */
  private patchOutput() {
    const out = getSuperdoughAudioController().output.destinationGain;
    if (!out) return;
    out.disconnect();
    out.connect(this.master.input);
    this.applyMasterFx();
  }

  /** The project's pump, EQ and compressor, with the pump track's channel as the key. */
  private applyMasterFx() {
    if (!this.project || !this.master) return;
    const m = masterFxOf(this.project);
    const orbit = pumpOrbit(this.project, m);
    const key = orbit === null ? null : getSuperdoughAudioController().getOrbit(orbit).output;
    this.master.setFx(m, key);
  }

  get isPlaying() {
    return this.scheduler?.started ?? false;
  }

  /** The decoded sample, for drawing its waveform. */
  sampleBuffer(id: string): AudioBuffer | undefined {
    return this.status.get(id) === 'ok' ? this.buffers.get(id) : undefined;
  }

  sampleStatus(id: string): SampleStatus | undefined {
    return this.status.get(id);
  }

  /** Register and preload every sample the project references. Returns when all have settled. */
  async loadSamples(project: Project) {
    await this.registerSamples([...Object.values(project.samples), ...METRONOME_SAMPLES]);
    // Tracks whose samples just became available can now be heard.
    if (this.project) this.update(this.project);
  }

  /** Register samples that are not (yet) in the project, e.g. to audition a file from a folder. */
  async previewSample(ref: SampleRef) {
    this.lastSoundAt = performance.now();
    await this.registerSamples([ref]);
    return this.status.get(ref.id) === 'ok';
  }

  private async registerSamples(refs: SampleRef[]) {
    const jobs: Promise<void>[] = [];
    for (const ref of refs) {
      const base = this.resolveUrl(ref);
      const known = this.urls.get(ref.id)?.split('?')[0] === base;
      const wasMissing = known && this.status.get(ref.id) === 'missing';
      if (known && !wasMissing) continue;
      // Strudel caches a failed load per URL, so a retry (the file was put back,
      // or the same WAV was imported again) needs a URL it hasn't seen.
      const url = wasMissing ? `${base}?retry=${++this.retries}` : base;
      this.urls.set(ref.id, url);
      this.setStatus(ref.id, 'loading');
      jobs.push(
        (async () => {
          try {
            await samples({ [soundKey(ref.id)]: [url] });
            const buf = await loadBuffer(url, this.ac);
            if (!buf || buf.length === 0) throw new Error('empty');
            this.buffers.set(ref.id, buf);
            this.setStatus(ref.id, 'ok');
          } catch {
            this.setStatus(ref.id, 'missing');
          }
        })(),
      );
    }
    await Promise.all(jobs);
  }

  private setStatus(id: string, s: SampleStatus) {
    this.status.set(id, s);
    this.onSampleStatus?.(id, s);
  }

  private missingSet(): Set<string> {
    const out = new Set<string>();
    for (const [id, s] of this.status) if (s !== 'ok') out.add(id);
    return out;
  }

  private buildSong(project: Project) {
    return songPattern(project.song, project.songLoop, (id) => this.build(project, id));
  }

  private songActiveAt(cycle: number | null) {
    return !!this.songSpan && cycle != null && cycle >= this.songSpan.origin && cycle < this.songSpan.until;
  }

  /** Where the song is at the audible cycle: entry index and pass, or null when the song isn't playing. */
  songState(): { index: number; pass: number; finished: boolean } | null {
    const c = this.audibleCycle();
    if (!this.project || !this.songActiveAt(c)) return null;
    const rel = c! - this.songSpan!.origin;
    const pos = songPosition(this.project.song, this.project.songLoop, rel);
    if (pos) return { index: pos.index, pass: pos.pass, finished: false };
    // Let the last hits ring for 2 s before calling the song finished.
    return { index: -1, pass: 0, finished: rel >= songLength(this.project.song) + 2 * cpsFromBpm(this.project.bpm) };
  }

  /** Whether the Code tab's code is what plays now. */
  get playingCode() {
    return this.isPlaying && this.code !== null;
  }

  /**
   * Play the Code tab's pattern instead of the grid. While anything plays, the code takes over at
   * the next bar line, so it stays in time; grid edits don't change what plays until a stop.
   */
  async playCode(p: StrudelPattern) {
    if (!this.project) return;
    if (this.isPlaying) {
      const at = nextBar(this.scheduler.lastEnd);
      this.code = p;
      this.queued = null;
      this.songSpan = null;
      this.live.schedule(p, at, at);
      return;
    }
    await this.play(p);
  }

  /** Switch between song and pattern playback. While playing, the change happens at the next bar. */
  setSongMode(on: boolean) {
    this.songMode = on;
    if (!this.project || !this.isPlaying) return;
    this.code = null;
    const playingSong = this.songActiveAt(this.scheduler.lastEnd);
    if (on && !playingSong && this.project.song.length) {
      this.settleQueued(this.scheduler.lastEnd);
      const at = nextBar(this.scheduler.lastEnd);
      this.queued = null;
      this.songSpan = { origin: at, until: Infinity };
      this.live.schedule(this.buildSong(this.project), at, at);
    } else if (!on && this.songSpan) {
      this.switchPattern(this.project.currentPatternId);
    }
  }

  private build(project: Project, patternId: string) {
    const pattern = project.patterns.find((p) => p.id === patternId) ?? currentPattern(project);
    return patternFromModel(project, pattern, { missingSamples: this.missingSet(), metronome: project.metronome });
  }

  /**
   * Apply an edited project. While playing, the change takes effect at the next
   * step boundary that has not been scheduled yet; the playing pattern keeps its phase.
   */
  update(project: Project) {
    this.project = project;
    this.master?.setVolume(project.masterVolume);
    if (getAudioContext() === this.ac) this.applyMasterFx();
    if (!this.scheduler) return;
    this.scheduler.setCps(this.cps());
    if (!this.isPlaying || this.code) return;
    this.settleQueued(this.scheduler.lastEnd);
    const from = nextStep(this.scheduler.lastEnd);
    const span = this.songSpan;
    if (span && from < span.until) {
      // Song (or a song about to start): rebuild it; the segment keeps the song's origin.
      if (from >= span.origin) this.live.schedule(this.buildSong(project), from);
      else this.live.schedule(this.build(project, this.playingPatternId ?? project.currentPatternId), from);
      if (span.origin > from) this.live.schedule(this.buildSong(project), span.origin, span.origin);
      if (this.queued) this.live.schedule(this.build(project, this.queued.patternId), this.queued.atCycle, this.queued.atCycle);
      return;
    }
    const playing = this.playingPatternId ?? project.currentPatternId;
    this.live.schedule(this.build(project, playing), from);
    if (this.queued) this.live.schedule(this.build(project, this.queued.patternId), this.queued.atCycle, this.queued.atCycle);
  }

  /** Queue a pattern switch at the next bar line without restarting playback. */
  switchPattern(patternId: string) {
    if (!this.project) return;
    if (!this.isPlaying) {
      this.playingPatternId = patternId;
      return;
    }
    // Leaving the code: the pattern takes over at the next bar.
    const fromCode = this.code !== null;
    this.code = null;
    this.settleQueued(this.scheduler.lastEnd);
    const inSong = this.songActiveAt(this.scheduler.lastEnd) || (this.songSpan && this.scheduler.lastEnd < this.songSpan.origin);
    if (!inSong && !fromCode && patternId === this.playingPatternId && !this.queued) return;
    const at = nextBar(this.scheduler.lastEnd);
    // Leaving the song: it plays until the bar line, then the pattern takes over.
    if (this.songSpan) this.songSpan.until = Math.max(this.songSpan.origin, at);
    this.queued = { patternId, atCycle: at };
    this.live.schedule(this.build(this.project, patternId), at, at);
  }

  /** Once a queued switch has been reached (scheduled or heard), it becomes the playing pattern. */
  private settleQueued(cycle: number | null) {
    if (this.queued && cycle != null && cycle >= this.queued.atCycle) {
      this.playingPatternId = this.queued.patternId;
      this.queued = null;
    }
  }

  /** Pattern audible right now (accounts for queued switches that have been reached). */
  get audiblePatternId(): string | null {
    const c = this.audibleCycle();
    if (this.project && this.songActiveAt(c)) {
      return songPosition(this.project.song, this.project.songLoop, c! - this.songSpan!.origin)?.entry.patternId ?? null;
    }
    this.settleQueued(c);
    return this.isPlaying ? this.playingPatternId : null;
  }

  /** Start playback: the grid (or the song), or the Code tab's pattern when one is given. */
  async play(code?: StrudelPattern) {
    if (!this.project) return;
    if (this.stopping) await this.stopping;
    await this.clockRunning();
    if (this.isPlaying) return;
    this.playingPatternId = this.project.currentPatternId;
    this.queued = null;
    this.code = code ?? null;
    if (code) {
      this.songSpan = null;
      this.live.reset(code);
    } else if (this.songMode && this.project.song.length) {
      this.songSpan = { origin: 0, until: Infinity };
      this.live.reset(this.buildSong(this.project));
    } else {
      this.songSpan = null;
      this.live.reset(this.build(this.project, this.playingPatternId));
    }
    this.scheduler.setCps(this.cps());
    await this.scheduler.start();
  }

  /**
   * Stop immediately: stop scheduling, fade the master out over 10 ms, then
   * discard the audio graph so already-scheduled hits and effect tails are silenced.
   */
  stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    this.lastSoundAt = performance.now();
    this.scheduler.stop();
    this.queued = null;
    this.songSpan = null;
    this.code = null;
    this.master.mute(this.ac.currentTime, 0.01);
    this.stopping = new Promise<void>((resolve) => {
      setTimeout(() => {
        getSuperdoughAudioController().reset();
        this.trackAnalysers.clear();
        this.patchOutput();
        this.master.unmute(this.ac.currentTime);
        this.stopping = null;
        resolve();
      }, 40);
    });
    return this.stopping;
  }

  /** The tempo playback runs at: the MIDI clock's while following one, else the project's. */
  private cps() {
    return this.clock ? cpsFromBpm(this.clock.bpm) * this.clock.rate : cpsFromBpm(this.project?.bpm ?? 120);
  }

  /** Follow a MIDI clock's tempo (null: back to the project's), playing `rate` times as fast to catch up. */
  setClockTempo(bpm: number | null, rate = 1) {
    this.clock = bpm ? { bpm, rate } : null;
    this.scheduler?.setCps(this.cps());
  }

  get clockBpm(): number | null {
    return this.clock?.bpm ?? null;
  }

  /**
   * When the music at `bar` (counted from the start of playback) reaches the speakers, in
   * performance.now() milliseconds; null when stopped.
   */
  timeOfBar(bar: number): number | null {
    const s = this.scheduler as any;
    if (!s?.started) return null;
    // A tempo change applies from the end of what has been scheduled, at the next clock tick.
    const pending = s.num_ticks_since_cps_change === 0 || s.seconds_at_cps_change == null;
    const t = pending
      ? (bar - s.lastEnd) / s.cps + s.lastTick + (s.clock?.duration ?? 0.05) + s.latency
      : (bar - s.num_cycles_at_cps_change) / s.cps + s.seconds_at_cps_change + s.latency;
    return this.perfTimeOf(t);
  }

  /** The bar reaching the speakers at a performance.now() time, or null when stopped. */
  barAt(perfMs: number): number | null {
    const c = this.audibleCycle();
    if (c == null) return null;
    return c + ((perfMs - performance.now()) / 1000) * (this.scheduler as any).cps;
  }

  /** An audio-clock time as the performance.now() time it is heard. */
  private perfTimeOf(t: number): number {
    const ts = this.ac.getOutputTimestamp?.();
    if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0)
      return ts.performanceTime + (t - ts.contextTime) * 1000;
    const outLatency = (this.ac.outputLatency || 0) + (this.ac.baseLatency || 0);
    return performance.now() + (t + outLatency - this.ac.currentTime) * 1000;
  }

  /** The cycle (bar) currently reaching the speakers, or null when stopped. */
  audibleCycle(): number | null {
    const s = this.scheduler as any;
    if (!s?.started || s.seconds_at_cps_change == null) return null;
    const outLatency = (this.ac.outputLatency || 0) + (this.ac.baseLatency || 0);
    return (this.ac.currentTime - outLatency - s.latency - s.seconds_at_cps_change) * s.cps + s.num_cycles_at_cps_change;
  }

  /** Cycle position relative to the start of the audible pattern, for playheads. */
  patternCycle(): number | null {
    const c = this.audibleCycle();
    if (c == null || c < 0) return null;
    if (this.project && this.songActiveAt(c)) {
      const pos = songPosition(this.project.song, this.project.songLoop, c - this.songSpan!.origin);
      return pos ? c - this.songSpan!.origin - pos.start : null;
    }
    return c - this.live.originAt(c);
  }

  /** Play a synth track's sound once, now (no sample to wait for). */
  async auditionSynth(controls: Record<string, unknown>) {
    this.lastSoundAt = performance.now();
    if (this.ac.state !== 'running') await this.ac.resume();
    await superdough({ ...controls, orbit: METRONOME_ORBIT + 1 }, this.ac.currentTime + LIVE_HIT_DELAY, 0.25);
  }

  /**
   * A live hit on a track (a pad, a key or a MIDI note): played now through the
   * track's own channel, so its effects apply and its meter moves.
   */
  async hit(controls: Record<string, unknown>, sampleId: string | null, velocity: number) {
    this.lastSoundAt = performance.now();
    if (!controls.s || (sampleId && this.status.get(sampleId) !== 'ok')) return;
    if (this.ac.state !== 'running') await this.ac.resume();
    // Superdough drops a sound whose start time has passed by the time its sample is ready (the
    // audio clock moves in steps, and finding the sample is asynchronous), so allow it a moment.
    await superdough({ ...controls, velocity }, this.ac.currentTime + LIVE_HIT_DELAY, sampleId ? 0.5 : 0.25);
    // The track's first sound makes its channel: tap it now so the meter shows this hit.
    if (typeof controls.orbit === 'number' && getAudioContext() === this.ac) this.analyserFor(controls.orbit);
  }

  /** Send the sound to a sound card, by its device id ('' is the system default). */
  async setOutput(deviceId: string) {
    const ac = this.ac as AudioContext & { setSinkId?: (id: string) => Promise<void>; sinkId?: string };
    if (!ac.setSinkId) throw new Error('Choosing a sound card is not supported here.');
    if ((ac.sinkId ?? '') === deviceId) return;
    await ac.setSinkId(deviceId);
  }

  /** The sound card in use ('' is the system default). */
  get outputId(): string {
    const id = (this.ac as AudioContext & { sinkId?: unknown }).sinkId;
    return typeof id === 'string' ? id : '';
  }

  /** Play a sample once, now, with optional track sound controls. */
  async audition(sampleId: string, controls: Record<string, unknown> = {}) {
    this.lastSoundAt = performance.now();
    if (this.status.get(sampleId) !== 'ok') return;
    if (this.ac.state !== 'running') await this.ac.resume();
    await superdough({ ...controls, s: soundKey(sampleId), orbit: METRONOME_ORBIT + 1 }, this.ac.currentTime + LIVE_HIT_DELAY, 0.5);
  }

  /** Peak levels since the last call: master L/R (pre-limiter), clip latch, and per-track peaks. */
  readMeters(trackCount: number) {
    // While an export is rendering, superdough's globals point at the offline context.
    if (!this.master || getAudioContext() !== this.ac) {
      return { left: 0, right: 0, clip: false, limiting: false, comp: 0, tracks: new Array<number>(trackCount).fill(0) };
    }
    const m = this.master.readPeaks();
    const now = this.ac.currentTime;
    if (m.l >= 1 || m.r >= 1) this.clipUntil = now + 2;
    const tracks: number[] = [];
    for (let i = 0; i < trackCount; i++) {
      const orbit = i + 1;
      const an = this.analyserFor(orbit);
      if (!an) {
        tracks.push(0);
        continue;
      }
      an.getFloatTimeDomainData(this.meterBuf);
      let p = 0;
      for (let k = 0; k < this.meterBuf.length; k++) p = Math.max(p, Math.abs(this.meterBuf[k]));
      tracks.push(p);
    }
    return { left: m.l, right: m.r, clip: now < this.clipUntil, limiting: m.reduction < -0.5, comp: this.master.compReduction(), tracks };
  }

  /** The meter tap on a track's channel, made when the channel first exists. */
  private analyserFor(orbit: number): AnalyserNode | undefined {
    let an = this.trackAnalysers.get(orbit);
    const node = getSuperdoughAudioController().nodes[orbit]?.output;
    if (!an && node) {
      an = this.ac.createAnalyser();
      an.fftSize = 2048;
      node.connect(an);
      this.trackAnalysers.set(orbit, an);
    }
    return an;
  }

  resetClip() {
    this.clipUntil = 0;
  }
}
