import { describe, expect, it } from 'vitest';
import { newProject } from '../src/model/defaults';
import { currentPattern, setStep } from '../src/model/ops';
import { beatToCode, codeSounds, codeToGrid, CodeError, evalCode } from '../src/engine/strudel/code';
import { patternFromModel, soundKey } from '../src/engine/strudel/fromModel';

const onsets = (p: any, cycles = 1) =>
  p
    .queryArc(0, cycles)
    .filter((h: any) => h.hasOnset())
    .map((h: any) => `${(h.whole.begin.valueOf() * 16).toFixed(3)}:${h.value.s}`)
    .sort();

describe('the Code tab reads Strudel', () => {
  it('plays mini-notation, chains and stacks', () => {
    const p = evalCode('s("bd*2 [~ sd]").gain(0.5)\n$: s("hh*4").fast(2)', { bd: 'K', sd: 'S', hh: 'H' });
    const haps = p.queryArc(0, 1).filter((h: any) => h.hasOnset());
    expect(haps.filter((h: any) => h.value.s === 'K')).toHaveLength(2);
    expect(haps.filter((h: any) => h.value.s === 'S')).toHaveLength(1);
    expect(haps.filter((h: any) => h.value.s === 'H')).toHaveLength(8);
    expect(haps.find((h: any) => h.value.s === 'K')?.value.gain).toBe(0.5);
  });
  it('knows arrow functions, arrays, arithmetic and single-quoted text', () => {
    const p = evalCode("stack(s('x').fast(4/2), note([60, 64].length ? \"60 64\" : 0))".replace(/note\(.*\)\)$/, 'note("60 64"))').replace('[60, 64].length ? ', ''), {});
    expect(onsets(p).length).toBe(4);
    const q = evalCode('s("a b").superimpose(x => x.fast(2).gain(0.5))');
    expect(q.queryArc(0, 1).filter((h: any) => h.value.gain === 0.5)).toHaveLength(4);
    expect(q.queryArc(0, 1)).toHaveLength(6);
    expect(evalCode('s("a").gain(-1 * -0.5 + 0.25)').queryArc(0, 1)[0].value.gain).toBe(0.75);
  });
  it('says where a mistake is', () => {
    const err = (code: string) => {
      try {
        evalCode(code);
      } catch (e) {
        return e as CodeError;
      }
      throw new Error('no error');
    };
    expect(err('s("bd").gain(').line).toBe(1);
    expect(err('\n\n  s("bd").nope(1)')).toMatchObject({ line: 3, col: 11 });
    expect(err('s("bd [")').message).toMatch(/mini-notation/);
    expect(err('').message).toMatch(/no code/);
    expect(err('42').message).toMatch(/pattern/);
  });
  it('cannot reach JavaScript or the computer', () => {
    for (const code of [
      'constructor',
      's("a").constructor("return process")()',
      's("a").__proto__',
      'globalThis',
      'window.close()',
      'require("fs")',
      'Function("return 1")()',
      's("a")["constructor"]',
      's("a").onTrigger(x => x)',
      's("a").withValue(x => x)',
      'eval("1")',
      'fetch("http://x")',
      's("a").log()',
      'x = 1',
      '`${1}`.length',
    ])
      expect(() => evalCode(code), code).toThrow(CodeError);
  });
});

describe('the beat as code', () => {
  it('plays the same hits as the grid (straight timing, every step sure to play)', () => {
    let p = newProject();
    const pat = currentPattern(p);
    p = setStep(p, pat.id, p.tracks[2].id, 5, { on: true, velocity: 0.4, ratchet: 3 });
    p = { ...p, swing: 50 };
    const code = beatToCode(p, currentPattern(p));
    expect(code).toMatch(/^\/\/ /);
    const { aliases } = codeSounds(p);
    const fromCode = evalCode(code, aliases);
    const fromGrid = patternFromModel(p, currentPattern(p));
    expect(onsets(fromCode, 2)).toEqual(onsets(fromGrid, 2));
    // Velocity comes through too.
    const v = (pp: any) => pp.queryArc(0, 1).filter((h: any) => h.hasOnset() && h.value.s === soundKey(p.tracks[2].sound.sampleId!)).map((h: any) => h.value.velocity);
    expect(v(fromCode)).toEqual(v(fromGrid));
  });
  it('round-trips through the grid', () => {
    let p = newProject();
    const pat = currentPattern(p);
    p = setStep(p, pat.id, p.tracks[0].id, 3, { on: true, velocity: 0.5 });
    p = setStep(p, pat.id, p.tracks[5].id, 7, { on: true, ratchet: 2 });
    const before = currentPattern(p);
    const res = codeToGrid(evalCode(beatToCode(p, before), codeSounds(p).aliases), p, 1);
    expect(res.unknown).toEqual([]);
    for (const t of p.tracks) {
      const a = before.lanes[t.id].steps.slice(0, 16).map((s) => (s.on ? `${s.ratchet}@${s.velocity.toFixed(2)}` : '-'));
      const b = res.lanes[t.id].steps.slice(0, 16).map((s) => (s.on ? `${s.ratchet}@${s.velocity.toFixed(2)}` : '-'));
      expect(b, t.name).toEqual(a);
    }
  });
  it('names tracks for code and reports sounds no track plays', () => {
    const p = newProject();
    const { names, aliases } = codeSounds(p);
    expect(names[0]).toMatchObject({ name: 'kick', short: 'bd', track: 0 });
    expect(aliases.track1).toBe(aliases.kick);
    const res = codeToGrid(evalCode('s("bd*4, ~ sd, cowbell_x")', aliases), p, 1);
    expect(res.unknown).toEqual(['cowbell_x']);
    expect(res.lanes[p.tracks[0].id].steps.filter((s) => s.on)).toHaveLength(4);
  });
});

describe('code in project files (format 7)', () => {
  it('is kept, and left out when empty', async () => {
    const { parseProject, serializeProject } = await import('../src/model/serialize');
    const { setCode } = await import('../src/model/ops');
    const p = setCode(newProject(), '$: s("kick*4")\n');
    expect(parseProject(serializeProject(p)).code).toBe('$: s("kick*4")\n');
    expect(serializeProject(setCode(p, '  \n'))).not.toContain('"code"');
    expect(parseProject(serializeProject({ ...p, code: 'x'.repeat(30000) })).code).toHaveLength(20000);
  });
});
