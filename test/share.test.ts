import { describe, expect, it } from 'vitest';
import { newProject } from '../src/model/defaults';
import { classicById, classicVariant } from '../src/model/rhythm';
import { parseProject, ProjectFormatError, serializeProject } from '../src/model/serialize';
import { BEAT_PREFIX, beatCodeCandidates, beatLink, decodeBeat, encodeBeat, findBeatCode, shareableProject } from '../src/model/share';
import {
  MAX_USER_TEMPLATES,
  TEMPLATES,
  addUserTemplate,
  cleanTemplateName,
  cleanUserTemplates,
  templateProject,
} from '../src/model/templates';
import type { Project } from '../src/model/types';

const hits = (p: Project, patternIndex: number) =>
  Object.values(p.patterns[patternIndex].lanes).reduce((n, l) => n + l.steps.slice(0, l.length).filter((s) => s.on).length, 0);

/** A project with a kit sample on track 1 and an imported sample on track 3. */
function withSamples(): Project {
  const p = newProject();
  const kit = { id: 'user:aaaa.wav', name: 'TR-808 bd', source: 'user' as const, file: 'aaaa.wav', kit: 'RolandTR808' };
  const own = { id: 'user:bbbb.wav', name: 'My snare', source: 'user' as const, file: 'bbbb.wav', originalName: 'snare.wav' };
  const unused = { id: 'user:cccc.wav', name: 'TR-808 sd', source: 'user' as const, file: 'cccc.wav', kit: 'RolandTR808' };
  return {
    ...p,
    samples: { ...p.samples, [kit.id]: kit, [own.id]: own, [unused.id]: unused },
    tracks: p.tracks.map((t, i) => (i === 0 ? { ...t, sound: { ...t.sound, sampleId: kit.id } } : i === 2 ? { ...t, name: 'My snare', sound: { ...t.sound, sampleId: own.id } } : t)),
  };
}

describe('templates', () => {
  it('every built-in template makes a valid project that survives a save and reopen', () => {
    for (const t of TEMPLATES) {
      const p = templateProject(t.id);
      expect(p.tracks.length, t.id).toBe(16);
      expect(p.patterns.length, t.id).toBe(4);
      expect(p.currentPatternId).toBe(p.patterns[0].id);
      expect(serializeProject(parseProject(serializeProject(p)))).toBe(serializeProject(p));
      if (t.classicId) classicById(t.classicId); // throws if the beat were renamed
    }
  });

  it('the starter template is the new-project beat, and Empty has no steps', () => {
    expect(hits(templateProject('starter'), 0)).toBe(hits(newProject(), 0));
    const e = templateProject('empty');
    expect(e.patterns.map((_, i) => hits(e, i))).toEqual([0, 0, 0, 0]);
    expect(e.bpm).toBe(120);
  });

  it('beat templates put the first variants on A to D at the beat tempo', () => {
    for (const t of TEMPLATES.filter((x) => x.classicId)) {
      const c = classicById(t.classicId!);
      // The named beat lookup falls back to the first beat for unknown ids; make sure it's the real one.
      expect(c.id, t.id).toBe(t.classicId);
      const p = templateProject(t.id);
      const n = Math.min(4, c.variants.length);
      for (let i = 0; i < n; i++) expect(hits(p, i), `${t.id} ${i}`).toBeGreaterThan(0);
      for (let i = n; i < 4; i++) expect(hits(p, i), `${t.id} ${i}`).toBe(0);
      expect(p.bpm, t.id).toBe(classicVariant(c, 0).bpm ?? c.bpm);
      expect(p.swing, t.id).toBe(classicVariant(c, 0).swing ?? c.swing);
    }
  });

  it('template ids and names are unique, and unknown ids give the starter beat', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(TEMPLATES.length);
    expect(hits(templateProject('nope'), 0)).toBe(hits(newProject(), 0));
  });

  it('user templates: tidy names, newest first, same name replaces, bad entries dropped', () => {
    expect(cleanTemplateName('  My \n  beat  ')).toBe('My beat');
    expect(cleanTemplateName('x'.repeat(200)).length).toBe(60);
    let list = addUserTemplate([], { name: 'One', text: '{}', saved: '1' });
    list = addUserTemplate(list, { name: 'Two', text: '{}', saved: '2' });
    list = addUserTemplate(list, { name: 'one', text: '{"a":1}', saved: '3' });
    expect(list.map((t) => t.name)).toEqual(['one', 'Two']);
    for (let i = 0; i < 60; i++) list = addUserTemplate(list, { name: `T${i}`, text: '{}', saved: '' });
    expect(list.length).toBe(MAX_USER_TEMPLATES);
    expect(cleanUserTemplates([{ name: 'A', text: 'x' }, { name: 'a', text: 'y' }, { name: '', text: 'z' }, { name: 'B' }, 'junk', { name: 'C', text: 'x'.repeat(2_000_001) }]))
      .toEqual([{ name: 'A', text: 'x', saved: '' }]);
    expect(cleanUserTemplates('nope')).toEqual([]);
  });
});

describe('sharing a beat', () => {
  it('round trip: the shared beat comes back the same', async () => {
    const p = templateProject('boom-bap');
    const { code, replaced } = await encodeBeat(p);
    expect(code.startsWith(BEAT_PREFIX)).toBe(true);
    expect(code).toMatch(/^BDB1-[A-Za-z0-9_-]+$/);
    expect(replaced).toEqual([]);
    const { project, kits } = await decodeBeat(code);
    expect(serializeProject(project)).toBe(serializeProject(p));
    expect(kits).toEqual([]);
  });

  it('is short: a four-pattern beat fits in a couple of thousand characters', async () => {
    const { code } = await encodeBeat(templateProject('house'));
    expect(code.length).toBeLessThan(2500);
  });

  it('keeps kit samples, leaves out unused ones, and swaps imported samples for the factory sound', async () => {
    const p = withSamples();
    const { project: shared, replaced } = shareableProject(p);
    expect(replaced).toEqual(['My snare']);
    expect(Object.keys(shared.samples)).toEqual(['user:aaaa.wav']);
    expect(shared.tracks[2].sound.sampleId).toBe('factory:snare');
    const { code } = await encodeBeat(p);
    const { project, kits } = await decodeBeat(code);
    expect(kits).toEqual(['RolandTR808']);
    expect(project.tracks[0].sound.sampleId).toBe('user:aaaa.wav');
    expect(project.samples['user:aaaa.wav']).toMatchObject({ kit: 'RolandTR808', file: 'aaaa.wav' });
    expect(project.samples['user:bbbb.wav']).toBeUndefined();
    expect(project.samples['factory:kick']).toBeDefined();
  });

  it('a synth track on an imported sample is not reported as changed', async () => {
    const p = withSamples();
    const q = { ...p, tracks: p.tracks.map((t, i) => (i === 2 ? { ...t, sound: { ...t.sound, source: 'synth' as const } } : t)) };
    expect(shareableProject(q).replaced).toEqual([]);
  });

  it('finds the code in a link, a message, a file, and when wrapped over lines', async () => {
    const { code } = await encodeBeat(templateProject('trap'));
    expect(findBeatCode(beatLink(code))).toBe(code);
    expect(findBeatCode(`Check this out: ${code} - cheers`)).toBe(code);
    expect(findBeatCode(`${code}\n`)).toBe(code);
    const wrapped = `Hi,\n\n${code.match(/.{1,70}/g)!.join('\n')}\nThanks\n`;
    const { project } = await decodeBeat(wrapped);
    expect(project.bpm).toBe(templateProject('trap').bpm);
    expect(beatCodeCandidates(wrapped)[0].endsWith('Thanks')).toBe(true);
    expect(findBeatCode('nothing here')).toBeNull();
  });

  it('refuses text that is not a code, and damaged or cut-off codes, with a clear message', async () => {
    await expect(decodeBeat('hello')).rejects.toThrow(/not a Ba-da-boom beat code/);
    const { code } = await encodeBeat(templateProject('house'));
    await expect(decodeBeat(code.slice(0, code.length - 40))).rejects.toBeInstanceOf(ProjectFormatError);
    await expect(decodeBeat(`${BEAT_PREFIX}AAAA`)).rejects.toThrow(/incomplete or damaged/);
  });

  it('refuses a code that unpacks to something huge', async () => {
    const big = new TextEncoder().encode(' '.repeat(5_000_000));
    const packed = new Uint8Array(await new Response(new Blob([big]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    let bin = '';
    for (const b of packed) bin += String.fromCharCode(b);
    const code = BEAT_PREFIX + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await expect(decodeBeat(code)).rejects.toThrow(/too big/);
  });
});
