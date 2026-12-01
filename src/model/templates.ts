// Project templates: named starting points for a new project. The built-in ones are
// made from the named beat library (the first variants of a beat on patterns A to D,
// at its tempo and swing); the user's own templates are saved projects kept in the
// app's settings.
import { emptyLane, newProject } from './defaults';
import { classicById, classicTempo, classicVariant, loadClassic } from './rhythm';
import type { Project } from './types';

export interface Template {
  id: string;
  name: string;
  about: string;
  /** The named beat it is made from, if any. */
  classicId?: string;
}

/** A template the user saved: the project as it was, in the project file format. */
export interface UserTemplate {
  name: string;
  text: string;
  /** When it was saved (ISO time). */
  saved: string;
}

export const MAX_USER_TEMPLATES = 50;
/** A saved template's project text, at most (a big project with 64-step lanes is ~300 KB). */
export const MAX_TEMPLATE_BYTES = 2_000_000;
export const MAX_TEMPLATE_NAME = 60;

const fromBeat = (classicId: string, name: string, about: string): Template => ({ id: classicId, name, about, classicId });

export const TEMPLATES: Template[] = [
  { id: 'starter', name: 'Starter beat', about: 'The simple beat a new project starts with.' },
  { id: 'empty', name: 'Empty', about: 'Nothing switched on, with the factory kit on all 16 tracks.' },
  fromBeat('boom-bap', 'Hip-hop: boom bap', 'Heavy kick, cracking snare on 2 and 4 and swung hats.'),
  fromBeat('lofi', 'Hip-hop: lo-fi', 'Lazy, laid-back hip-hop.'),
  fromBeat('trap', 'Trap', 'Half-time snare and fast hi-hat rolls.'),
  fromBeat('drill', 'UK drill', 'Sliding, syncopated drill.'),
  fromBeat('house', 'House', 'Four-on-the-floor kick with off-beat hats.'),
  fromBeat('techno', 'Techno', 'Driving four-on-the-floor techno.'),
  fromBeat('disco', 'Disco', 'Open hats on the off-beat.'),
  fromBeat('garage', 'UK garage', 'Shuffled two-step garage.'),
  fromBeat('dubstep', 'Dubstep', 'Half-time dubstep.'),
  fromBeat('breakbeat', 'Breakbeat', 'Broken beats.'),
  fromBeat('two-step', 'Drum and bass', 'Two-step drum and bass.'),
  fromBeat('jungle', 'Jungle', 'Chopped-up breaks.'),
  fromBeat('rock', 'Rock', 'Straight rock beats.'),
  fromBeat('funk', 'Funk', 'Syncopated funk with ghost notes.'),
  fromBeat('reggae', 'Reggae', 'One drop reggae.'),
  fromBeat('afrobeat', 'Afrobeat', 'Afrobeat grooves.'),
  fromBeat('jazz-swing', 'Jazz swing', 'Ride cymbal swing.'),
];

const PATTERN_COUNT = 4;

/** A new project from a built-in template; unknown ids give the starter beat. */
export function templateProject(id: string): Project {
  const t = TEMPLATES.find((x) => x.id === id);
  const p = newProject();
  if (!t || t.id === 'starter') return p;
  // Start from silence: the starter beat's steps are cleared on every pattern.
  let q: Project = { ...p, patterns: p.patterns.map((pt) => ({ ...pt, lanes: Object.fromEntries(Object.keys(pt.lanes).map((k) => [k, emptyLane()])) })) };
  if (!t.classicId) return q;
  const c = classicById(t.classicId);
  const ids = q.patterns.map((pt) => pt.id);
  const n = Math.min(PATTERN_COUNT, c.variants.length);
  for (let i = 0; i < n; i++) q = loadClassic({ ...q, currentPatternId: ids[i] }, { classicId: c.id, variant: i, tempo: false });
  return { ...q, ...classicTempo(c, classicVariant(c, 0)), currentPatternId: ids[0] };
}

/** A saved template's name, tidied: trimmed, one line and not too long. */
export function cleanTemplateName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_TEMPLATE_NAME);
}

/** The user's templates with `t` added, replacing one of the same name (newest first). */
export function addUserTemplate(list: UserTemplate[], t: UserTemplate): UserTemplate[] {
  const key = t.name.toLowerCase();
  return [t, ...list.filter((x) => x.name.toLowerCase() !== key)].slice(0, MAX_USER_TEMPLATES);
}

/** The user's templates from settings, keeping only well-formed ones. */
export function cleanUserTemplates(raw: unknown): UserTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: UserTemplate[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    const name = typeof v?.name === 'string' ? cleanTemplateName(v.name) : '';
    const text = typeof v?.text === 'string' && v.text.length <= MAX_TEMPLATE_BYTES ? v.text : '';
    if (!name || !text || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, text, saved: typeof v?.saved === 'string' ? v.saved.slice(0, 40) : '' });
    if (out.length >= MAX_USER_TEMPLATES) break;
  }
  return out;
}
