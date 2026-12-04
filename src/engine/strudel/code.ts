// The Code tab: the beat as Strudel code, and Strudel code that plays.
//
// Code is never run as JavaScript. A small interpreter reads a safe part of Strudel's
// language: function calls (s, note, stack, cat …), chained pattern methods
// (.fast(2), .gain(0.8), .every(4, x => x.rev()) …), numbers, strings, arrays, simple
// arithmetic and one-parameter arrow functions. Only Strudel's own pattern functions and
// methods can be called, so code from a shared project cannot reach the computer.
// Double-quoted and backtick strings are mini-notation, single-quoted strings are plain
// text, as in Strudel.
import * as core from '@strudel/core';
import { mini } from '@strudel/mini';
import { STEPS_PER_BAR, type Lane, type Pattern, type Project, type Step, type Track } from '../../model/types';
import { emptyStep } from '../../model/defaults';
import { hasSound, isAudible, soundKey, stepControls, trackControls } from './fromModel';
import type { StrudelPattern } from './strudel';

const c = core as unknown as Record<string, any>;
const PatternClass = c.Pattern as { prototype: Record<string, unknown> };
const isPattern = (v: unknown): v is StrudelPattern => v instanceof (c.Pattern as any);

/** A mistake in the code, with where it is (1-based). */
export class CodeError extends Error {
  constructor(
    message: string,
    readonly line: number,
    readonly col: number,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------- what code may call

/** Pattern-making functions code may call by name. Control names (gain, pan …) are added below. */
const FUNCTIONS = [
  's', 'sound', 'n', 'note', 'stack', 'cat', 'seq', 'sequence', 'fastcat', 'slowcat', 'timeCat', 'timecat', 'polymeter',
  'polyrhythm', 'pure', 'run', 'irand', 'choose', 'chooseCycles', 'randcat', 'arrange', 'euclid', 'struct', 'mask',
];
/** Patterns code may name (signals and silence). */
const VALUES = ['silence', 'rand', 'perlin', 'sine', 'cosine', 'saw', 'isaw', 'tri', 'square', 'sine2', 'saw2', 'tri2', 'square2', 'cosine2', 'isaw2'];
/** Pattern methods that reach outside the sound (logging, drawing, triggers) or the object itself. */
const BLOCKED_METHODS = new Set(['constructor', 'onTrigger', 'onTriggerTime', 'log', 'logValues', 'drawLine', 'worklet', 'FX', 'withValue', 'fmap', 'withHap', 'withHaps', 'withContext', 'setContext', 'query', 'queryArc', 'withState', 'withQuerySpan', 'withQueryTime', 'withHapSpan', 'withHapTime', 'splitQueries', 'withQuerySpanMaybe', 'appWhole', 'appBoth', 'appLeft', 'appRight', 'bind', 'bindWhole', 'filterHaps', 'filterValues', 'tag']);

const globals = new Map<string, unknown>();
for (const name of FUNCTIONS) if (typeof c[name] === 'function') globals.set(name, c[name]);
for (const name of VALUES) if (isPattern(c[name])) globals.set(name, c[name]);
// Every control (gain, pan, speed, lpf …) is also a function, e.g. gain("0.5 1").
for (const [name, v] of Object.entries(c)) if (typeof v === 'function' && typeof c.isControlName === 'function' && c.isControlName(name)) globals.set(name, v);

function methodAllowed(name: string): boolean {
  if (name.startsWith('_') || BLOCKED_METHODS.has(name)) return false;
  if (!Object.prototype.hasOwnProperty.call(PatternClass.prototype, name)) return false;
  return typeof PatternClass.prototype[name] === 'function';
}

// ---------------------------------------------------------------- reading the code

type Tok = { t: 'num' | 'str' | 'mini' | 'id' | 'punct' | 'end'; v: string; line: number; col: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0, line = 1, col = 1;
  const adv = (n: number) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === '\n') (line++, (col = 1));
      else col++;
      i++;
    }
  };
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      adv(1);
      continue;
    }
    if (src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') adv(1);
      continue;
    }
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) throw new CodeError('A comment starts here but never ends (*/ is missing)', line, col);
      adv(end + 2 - i);
      continue;
    }
    const at = { line, col };
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i))!;
      out.push({ t: 'num', v: m[0], ...at });
      adv(m[0].length);
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.slice(i))!;
      out.push({ t: 'id', v: m[0], ...at });
      adv(m[0].length);
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== ch) {
        if (src[j] === '\\' && j + 1 < src.length) {
          s += src[j + 1];
          j += 2;
        } else {
          if (src[j] === '\n' && ch !== '`') throw new CodeError('A text in quotes runs past the end of the line', at.line, at.col);
          s += src[j++];
        }
      }
      if (j >= src.length) throw new CodeError(`A text in quotes is missing its closing ${ch}`, at.line, at.col);
      out.push({ t: ch === "'" ? 'str' : 'mini', v: s, ...at });
      adv(j + 1 - i);
      continue;
    }
    if (src.startsWith('=>', i)) {
      out.push({ t: 'punct', v: '=>', ...at });
      adv(2);
      continue;
    }
    if ('()[],.;:+-*/'.includes(ch)) {
      out.push({ t: 'punct', v: ch, ...at });
      adv(1);
      continue;
    }
    throw new CodeError(`"${ch}" can't be used here`, line, col);
  }
  out.push({ t: 'end', v: '', line, col });
  return out;
}

type Node =
  | { k: 'num'; v: number; at: Tok }
  | { k: 'str'; v: string; at: Tok }
  | { k: 'mini'; v: string; at: Tok }
  | { k: 'id'; v: string; at: Tok }
  | { k: 'arr'; items: Node[]; at: Tok }
  | { k: 'call'; fn: Node; args: Node[]; at: Tok }
  | { k: 'method'; obj: Node; name: string; args: Node[]; at: Tok }
  | { k: 'arrow'; param: string; body: Node; at: Tok }
  | { k: 'bin'; op: string; a: Node; b: Node; at: Tok }
  | { k: 'neg'; a: Node; at: Tok };

class Parser {
  private i = 0;
  constructor(private toks: Tok[]) {}
  private peek(o = 0) {
    return this.toks[Math.min(this.i + o, this.toks.length - 1)];
  }
  private next() {
    return this.toks[this.i++];
  }
  private is(v: string, o = 0) {
    const t = this.peek(o);
    return t.t === 'punct' && t.v === v;
  }
  private expect(v: string) {
    const t = this.next();
    if (t.t !== 'punct' || t.v !== v) throw new CodeError(t.t === 'end' ? `"${v}" is missing at the end` : `"${v}" was expected here, not "${t.v}"`, t.line, t.col);
    return t;
  }
  /** Statements, each an expression, separated by new lines or semicolons; "$:" labels are allowed. */
  program(): Node[] {
    const out: Node[] = [];
    while (this.peek().t !== 'end') {
      if (this.is(';')) {
        this.next();
        continue;
      }
      // $: or name: before a statement, as in Strudel.
      if (this.peek().t === 'id' && this.is(':', 1)) {
        this.i += 2;
        continue;
      }
      out.push(this.expr());
    }
    return out;
  }
  expr(): Node {
    // x => body
    if (this.peek().t === 'id' && this.is('=>', 1)) {
      const p = this.next();
      this.next();
      return { k: 'arrow', param: p.v, body: this.expr(), at: p };
    }
    if (this.is('(') && this.peek(1).t === 'id' && this.is(')', 2) && this.is('=>', 3)) {
      this.next();
      const p = this.next();
      this.next();
      this.next();
      return { k: 'arrow', param: p.v, body: this.expr(), at: p };
    }
    return this.additive();
  }
  private additive(): Node {
    let a = this.term();
    while (this.is('+') || this.is('-')) {
      const op = this.next();
      a = { k: 'bin', op: op.v, a, b: this.term(), at: op };
    }
    return a;
  }
  private term(): Node {
    let a = this.unary();
    while (this.is('*') || this.is('/')) {
      const op = this.next();
      a = { k: 'bin', op: op.v, a, b: this.unary(), at: op };
    }
    return a;
  }
  private unary(): Node {
    if (this.is('-')) {
      const t = this.next();
      return { k: 'neg', a: this.unary(), at: t };
    }
    return this.postfix();
  }
  private postfix(): Node {
    let n = this.primary();
    for (;;) {
      if (this.is('.')) {
        this.next();
        const name = this.next();
        if (name.t !== 'id') throw new CodeError('A name was expected after "."', name.line, name.col);
        const args = this.is('(') ? this.args() : null;
        if (!args) throw new CodeError(`.${name.v} needs brackets, like .${name.v}(…)`, name.line, name.col);
        n = { k: 'method', obj: n, name: name.v, args, at: name };
      } else if (this.is('(') && n.k === 'id') {
        n = { k: 'call', fn: n, args: this.args(), at: n.at };
      } else return n;
    }
  }
  private args(): Node[] {
    this.expect('(');
    const out: Node[] = [];
    while (!this.is(')')) {
      if (this.peek().t === 'end') break;
      out.push(this.expr());
      if (!this.is(')') && this.peek().t !== 'end') this.expect(',');
    }
    const t = this.peek();
    if (t.t === 'end') throw new CodeError('A closing ")" is missing', t.line, t.col);
    this.expect(')');
    return out;
  }
  private primary(): Node {
    const t = this.next();
    if (t.t === 'num') return { k: 'num', v: Number(t.v), at: t };
    if (t.t === 'str') return { k: 'str', v: t.v, at: t };
    if (t.t === 'mini') return { k: 'mini', v: t.v, at: t };
    if (t.t === 'id') return { k: 'id', v: t.v, at: t };
    if (t.t === 'punct' && t.v === '(') {
      const e = this.expr();
      this.expect(')');
      return e;
    }
    if (t.t === 'punct' && t.v === '[') {
      const items: Node[] = [];
      while (!this.is(']')) {
        items.push(this.expr());
        if (!this.is(']')) this.expect(',');
      }
      this.expect(']');
      return { k: 'arr', items, at: t };
    }
    if (t.t === 'end') throw new CodeError('The code stops in the middle of something', t.line, t.col);
    throw new CodeError(`"${t.v}" can't be used here`, t.line, t.col);
  }
}

// ---------------------------------------------------------------- running it

type Env = Map<string, unknown>;

function miniPattern(text: string, at: Tok): StrudelPattern {
  try {
    return mini(text) as StrudelPattern;
  } catch (e) {
    throw new CodeError(`The mini-notation "${text}" has a mistake: ${(e as Error).message.split('\n')[0]}`, at.line, at.col);
  }
}

function run(n: Node, env: Env): unknown {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'str':
      return n.v;
    case 'mini':
      return miniPattern(n.v, n.at);
    case 'arr':
      return n.items.map((x) => run(x, env));
    case 'id': {
      if (env.has(n.v)) return env.get(n.v);
      if (globals.has(n.v)) return globals.get(n.v);
      throw new CodeError(`"${n.v}" isn't something the Code tab knows`, n.at.line, n.at.col);
    }
    case 'neg': {
      const a = run(n.a, env);
      if (typeof a !== 'number') throw new CodeError('"-" only works on numbers here', n.at.line, n.at.col);
      return -a;
    }
    case 'bin': {
      const a = run(n.a, env), b = run(n.b, env);
      if (typeof a !== 'number' || typeof b !== 'number') throw new CodeError(`"${n.op}" only works on numbers here`, n.at.line, n.at.col);
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : a / b;
    }
    case 'arrow':
      return (x: unknown) => {
        const inner = new Map(env);
        inner.set(n.param, x);
        return run(n.body, inner);
      };
    case 'call': {
      const name = (n.fn as { v: string }).v;
      const f = env.has(name) ? env.get(name) : globals.get(name);
      if (typeof f !== 'function') throw new CodeError(`"${name}" isn't a function the Code tab knows`, n.at.line, n.at.col);
      return guard(() => f(...n.args.map((a) => run(a, env))), n.at, name);
    }
    case 'method': {
      const obj = run(n.obj, env);
      const target = isPattern(obj) ? obj : typeof obj === 'string' || typeof obj === 'number' ? (c.reify(obj) as StrudelPattern) : null;
      if (!target) throw new CodeError(`.${n.name}(…) only works on patterns`, n.at.line, n.at.col);
      if (!methodAllowed(n.name)) throw new CodeError(`.${n.name}(…) isn't a pattern method the Code tab knows`, n.at.line, n.at.col);
      const args = n.args.map((a) => run(a, env));
      return guard(() => (target as any)[n.name](...args), n.at, `.${n.name}`);
    }
  }
}

function guard<T>(f: () => T, at: Tok, what: string): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof CodeError) throw e;
    throw new CodeError(`${what} didn't work: ${(e as Error)?.message ?? e}`, at.line, at.col);
  }
}

/**
 * Turn code into one pattern: each statement is a layer, and the layers play together.
 * Sound names in the code are turned into the app's own sounds with `aliases`.
 */
export function evalCode(code: string, aliases: Record<string, string> = {}): StrudelPattern {
  const program = new Parser(tokenize(code)).program();
  if (!program.length) throw new CodeError('There is no code to play yet', 1, 1);
  const layers = program.map((n) => {
    const v = run(n, new Map());
    if (!isPattern(v)) throw new CodeError('Each line should make a pattern, such as s("kick ~ snare ~")', n.at.line, n.at.col);
    return v;
  });
  const all = (layers.length === 1 ? layers[0] : c.stack(...layers)) as StrudelPattern;
  // Each hap gets its own copy of its values (see ownValues in fromModel.ts), with sound names
  // turned into the app's sounds.
  return all.withValue((v: unknown) => {
    if (!v || typeof v !== 'object') return v;
    const o = { ...(v as Record<string, unknown>) };
    if (typeof o.s === 'string') {
      // "kick:2" picks a sample by number in Strudel; the app has one sound per name.
      const name = o.s.split(':')[0];
      if (aliases[name]) o.s = aliases[name];
    }
    return o;
  });
}

// ---------------------------------------------------------------- sound names

const SHORT: Record<string, string> = {
  kick: 'bd', 'bass drum': 'bd', snare: 'sd', 'closed hat': 'hh', 'hi-hat': 'hh', 'hihat': 'hh', 'open hat': 'oh', clap: 'cp', rim: 'rim', 'rim shot': 'rim',
  'low tom': 'lt', 'mid tom': 'mt', 'high tom': 'ht', cowbell: 'cb', crash: 'cr', ride: 'rd', clave: 'cl', shaker: 'sh', conga: 'cg',
};

/** The name a track goes by in code: its name in lower case, with _ for spaces ("Closed Hat" -> closed_hat). */
export function codeName(track: Track): string {
  const base = track.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return /^[a-z]/.test(base) ? base : `t_${base || 'track'}`;
}

/**
 * Sound names code can use, and the app sound each plays: every sample track by its name
 * (kick, closed_hat …), the usual short names for a drum kit (bd, sd, hh …) and track1..track16.
 */
export function codeSounds(project: Project): { names: { name: string; short?: string; track: number }[]; aliases: Record<string, string> } {
  const aliases: Record<string, string> = {};
  const names: { name: string; short?: string; track: number }[] = [];
  const used = new Set<string>();
  project.tracks.forEach((t, i) => {
    if (t.sound.source !== 'sample' || !t.sound.sampleId) return;
    const key = soundKey(t.sound.sampleId);
    let name = codeName(t);
    if (used.has(name)) name = `${name}_${i + 1}`;
    used.add(name);
    aliases[name] = key;
    aliases[`track${i + 1}`] = key;
    const short = SHORT[t.name.toLowerCase()];
    const entry: { name: string; short?: string; track: number } = { name, track: i };
    if (short && !used.has(short)) {
      used.add(short);
      aliases[short] = key;
      entry.short = short;
    }
    names.push(entry);
  });
  return { names, aliases };
}

// ---------------------------------------------------------------- the beat as code

/** Control values that change nothing, left out of the beat's code. */
const DEFAULTS: Record<string, unknown> = { velocity: 1, pan: 0.5, speed: 1, begin: 0, end: 1 };
const num = (v: number) => String(Math.round(v * 1000) / 1000);
const fmt = (v: unknown) => (typeof v === 'number' ? num(v) : typeof v === 'string' ? `'${v}'` : String(v));

/** One track's lane as a line of code, or null when it has nothing to play. */
function laneCode(project: Project, track: Track, index: number, lane: Lane, name: string): string | null {
  if (!hasSound(track)) return null;
  const steps = lane.steps.slice(0, lane.length);
  if (!steps.some((s) => s.on)) return null;
  const controls = trackControls(track, index, project);
  const synth = track.sound.source === 'synth';
  const per = steps.map((s) => (s.on ? stepControls(controls, s) : null));
  const cell = (s: Step) => `${s.ratchet > 1 ? `*${s.ratchet}` : ''}${s.probability < 1 ? `?${num(1 - s.probability)}` : ''}`;
  // The rhythm: the sound name (or the note, for a synth) on each step that plays.
  const head = synth
    ? `note("${steps.map((s, i) => (s.on ? `${num(per[i]!.note as number)}${cell(s)}` : '~')).join(' ')}").s('${track.sound.wave}')`
    : `s("${steps.map((s) => (s.on ? `${name}${cell(s)}` : '~')).join(' ')}")`;
  const parts = [head];
  if (lane.length !== STEPS_PER_BAR) parts.push(`.slow(${num(lane.length / STEPS_PER_BAR)})`);
  const skip = new Set(['s', 'note']);
  const keys = new Set<string>();
  for (const p of per) if (p) for (const k of Object.keys(p)) if (!skip.has(k) && p[k] !== undefined) keys.add(k);
  const first = per.find(Boolean)!;
  for (const k of keys) {
    const vals = per.map((p) => (p ? p[k] : undefined));
    const on = vals.filter((v, i) => steps[i].on);
    const same = on.every((v) => v === on[0]);
    if (same) {
      if (DEFAULTS[k] === on[0] || (k === 'attack' && (on[0] as number) <= 0.001)) continue;
      parts.push(`.${k}(${fmt(first[k])})`);
    } else if (on.every((v) => typeof v === 'number')) {
      // Changes step by step: a mini-notation line with the value on each step (the rests take any value).
      parts.push(`.${k}("${vals.map((v) => num((v as number | undefined) ?? (on[0] as number))).join(' ')}")`);
    } else parts.push(`.${k}(${fmt(first[k])})`);
  }
  return parts.join('');
}

/**
 * The pattern as Strudel code: one line per track that plays. Swing, microtiming and
 * which hits a chance step plays come out a little differently from the grid.
 */
export function beatToCode(project: Project, pattern: Pattern): string {
  const { names } = codeSounds(project);
  const nameOf = new Map(names.map((n) => [n.track, n.name]));
  const lines = [`// ${pattern.name} from ${project.name || 'Ba-da-boom'}, ${num(project.bpm)} BPM. Each line is one track; press Play code to hear it.`];
  project.tracks.forEach((t, i) => {
    const lane = pattern.lanes[t.id];
    if (!lane) return;
    const line = laneCode(project, t, i, lane, nameOf.get(i) ?? codeName(t));
    if (!line) return;
    lines.push(isAudible(t, project.tracks) ? `$: ${line}` : `// muted: ${line}`);
  });
  if (lines.length === 1) lines.push('$: s("kick ~ ~ ~ snare ~ ~ ~ kick ~ kick ~ snare ~ ~ ~")');
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------- code onto the grid

export interface GridResult {
  /** The pattern's lanes, keyed by track id. */
  lanes: Record<string, Lane>;
  hits: number;
  /** Sound names in the code that no track plays. */
  unknown: string[];
  /** Hits that fell between steps and were moved to the nearest one. */
  moved: number;
}

/**
 * What the code plays over `bars` bars, written onto the grid: each hit goes to the track
 * whose sound it plays, on the step it falls in, with its velocity. More
 * than one hit in a step makes a ratchet. Tracks the code doesn't play are emptied, except
 * muted ones, which keep their steps.
 */
export function codeToGrid(pattern: StrudelPattern, project: Project, bars: number): GridResult {
  const length = Math.max(1, Math.min(4, Math.round(bars))) * STEPS_PER_BAR;
  const byKey = new Map<string, number>();
  project.tracks.forEach((t, i) => {
    if (t.sound.source === 'sample' && t.sound.sampleId && !byKey.has(soundKey(t.sound.sampleId))) byKey.set(soundKey(t.sound.sampleId), i);
    if (t.sound.source === 'synth' && !byKey.has(t.sound.wave)) byKey.set(t.sound.wave, i);
  });
  const lanes: Record<string, Lane> = {};
  // Muted tracks are commented out in the code, so they keep their steps.
  const current = project.patterns.find((p) => p.id === project.currentPatternId);
  for (const t of project.tracks)
    lanes[t.id] = t.mute && current?.lanes[t.id] ? structuredClone(current.lanes[t.id]) : { length, steps: Array.from({ length: Math.max(64, length) }, emptyStep) };
  const muted = new Set(project.tracks.filter((t) => t.mute).map((t) => t.id));
  const unknown = new Set<string>();
  let hits = 0, moved = 0;
  const haps = pattern.queryArc(0, length / STEPS_PER_BAR).filter((h) => h.hasOnset());
  for (const h of haps) {
    const v = (h.value ?? {}) as Record<string, unknown>;
    const s = typeof v.s === 'string' ? v.s : null;
    const track = s ? byKey.get(s) : undefined;
    if (track === undefined) {
      if (s) unknown.add(s);
      continue;
    }
    const pos = h.whole!.begin.valueOf() * STEPS_PER_BAR;
    // A hit inside a step (a ratchet, or off the grid) counts for the step it falls in.
    const step = Math.floor(pos + 1e-6);
    if (pos - step > 1e-6 && !lanes[project.tracks[track].id].steps[step]?.on) moved++;
    if (step < 0 || step >= length || muted.has(project.tracks[track].id)) continue;
    const st = lanes[project.tracks[track].id].steps[step];
    const vel = Math.max(0, Math.min(1, typeof v.velocity === 'number' ? v.velocity : 1));
    if (st.on) st.ratchet = Math.min(8, st.ratchet + 1);
    else Object.assign(st, { on: true, velocity: vel });
    hits++;
  }
  return { lanes, hits, unknown: [...unknown], moved };
}
