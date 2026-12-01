// Sharing a beat as a short code: the project, without the user's own sample files, packed
// (deflate) and written in URL-safe base64 after a "BDB1-" prefix. The same code goes in a
// badaboom:// link, which opens the app, and in a small .bdbeat file.
//
// Sounds travel by name: the factory sounds and the drum machine kits are on every copy of
// the app (a kit that is missing is downloaded when the beat is opened). Samples the user
// imported can't go in a code, so those tracks play the factory sound for that track instead.
import { FACTORY_SAMPLES } from './factory';
import { parseProject, ProjectFormatError, serializeProject } from './serialize';
import type { Project, SampleRef } from './types';

export const BEAT_PREFIX = 'BDB1-';
export const BEAT_LINK = 'badaboom://beat/';
export const BEAT_EXT = 'bdbeat';
/** The unpacked project text, at most; a shared beat is far smaller, this stops a crafted code. */
const MAX_TEXT = 4_000_000;
/** A code longer than this is not a beat (a full 16-track, 64-step project packs to ~30 KB). */
const MAX_CODE = 1_000_000;

const factoryFor = (index: number) => `factory:${FACTORY_SAMPLES[index % FACTORY_SAMPLES.length].key}`;

/**
 * The project as it is shared: only the samples its tracks use, and the user's own samples
 * (not from a kit) swapped for the factory sound of that track. `replaced` names those tracks.
 */
export function shareableProject(p: Project): { project: Project; replaced: string[] } {
  const replaced: string[] = [];
  const samples: Record<string, SampleRef> = {};
  const tracks = p.tracks.map((t, i) => {
    const id = t.sound.sampleId;
    const ref = id ? p.samples[id] : undefined;
    if (!id || !ref || ref.source === 'factory') return t;
    if (ref.kit) {
      samples[id] = { id, name: ref.name, source: 'user', file: ref.file, kit: ref.kit };
      return t;
    }
    if (t.sound.source === 'sample') replaced.push(t.name);
    return { ...t, sound: { ...t.sound, sampleId: factoryFor(i) } };
  });
  return { project: { ...p, tracks, samples }, replaced };
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, max: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new ProjectFormatError('This beat code is too big.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** The code for a project, and the tracks whose own samples could not be included. */
export async function encodeBeat(p: Project): Promise<{ code: string; replaced: string[] }> {
  const { project, replaced } = shareableProject(p);
  const raw = JSON.parse(serializeProject(project));
  // The factory sounds are in every project (parseProject adds them back); no need to send them.
  raw.samples = Object.fromEntries(Object.entries(raw.samples as Record<string, SampleRef>).filter(([, r]) => r.source !== 'factory'));
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(raw)), new CompressionStream('deflate-raw'), MAX_TEXT);
  return { code: BEAT_PREFIX + toBase64Url(packed), replaced };
}

/**
 * The possible beat codes in some text: the code itself, a badaboom:// link, a .bdbeat file or a
 * message containing one. Mail programs can wrap a long code over several lines, so the lines
 * after it that look like more code are joined on too; the longest join comes first.
 */
export function beatCodeCandidates(text: string): string[] {
  const at = text.indexOf(BEAT_PREFIX);
  if (at < 0) return [];
  const lines = text.slice(at, at + MAX_CODE * 2).split(/\r?\n/);
  const first = /^BDB1-[A-Za-z0-9_-]+/.exec(lines[0]);
  if (!first) return [];
  const out = [first[0]];
  // Only when the code runs to the end of its line can the next lines be more of it.
  if (first[0].length === lines[0].trimEnd().length) {
    for (const line of lines.slice(1, 200)) {
      const t = line.trim();
      if (!/^[A-Za-z0-9_-]+$/.test(t)) break;
      out.push(out[out.length - 1] + t);
    }
  }
  return out.filter((c) => c.length <= MAX_CODE).reverse();
}

/** The beat code in some text (see beatCodeCandidates), or null. */
export const findBeatCode = (text: string): string | null => beatCodeCandidates(text).at(-1) ?? null;

/** The link that opens a beat in the app. */
export const beatLink = (code: string) => BEAT_LINK + code;

/** The project in a beat code, and the drum machine kits its sounds come from. Throws ProjectFormatError. */
export async function decodeBeat(text: string): Promise<{ project: Project; kits: string[] }> {
  const candidates = beatCodeCandidates(text);
  if (!candidates.length) throw new ProjectFormatError('That is not a Ba-da-boom beat code. A code starts with BDB1-.');
  let error: unknown = null;
  for (const code of candidates) {
    let bytes: Uint8Array;
    try {
      bytes = await pipe(fromBase64Url(code.slice(BEAT_PREFIX.length)), new DecompressionStream('deflate-raw'), MAX_TEXT);
    } catch (e) {
      error ??= e;
      continue;
    }
    const project = parseProject(new TextDecoder().decode(bytes));
    const kits = [...new Set(Object.values(project.samples).map((r) => r.kit).filter((k): k is string => !!k))];
    return { project, kits };
  }
  if (error instanceof ProjectFormatError) throw error;
  throw new ProjectFormatError('This beat code is incomplete or damaged. Copy the whole code and try again.');
}
