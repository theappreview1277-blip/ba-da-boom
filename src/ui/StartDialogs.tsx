// Starting points and sharing: the New project dialog (built-in templates, the user's own
// templates, saving this project as one) and the Share dialog (a beat as a code, a link or a
// small file, and opening a beat someone sent).
import { useEffect, useMemo, useState } from 'react';
import { parseProject, serializeProject } from '../model/serialize';
import { beatLink, encodeBeat, findBeatCode } from '../model/share';
import { TEMPLATES, addUserTemplate, cleanTemplateName, templateProject, type UserTemplate } from '../model/templates';
import type { Project } from '../model/types';
import { inPlugin } from '../plugin/bridge';
import { Dialog } from './Dialogs';
import { PatternPreview } from './PatternPreview';
import { desktop } from './desktop';
import { ipcMessage, type AppCtx } from './appContext';

/** Copies text, with a fallback for when the clipboard API is refused. */
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('The clipboard is not available.');
  }
}

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

export function NewProjectDialog({ ctx, project, onClose, onPick }: {
  ctx: AppCtx;
  project: Project;
  onClose: () => void;
  /** Start a new project from this one (the caller asks about unsaved changes first). */
  onPick: (p: Project) => void;
}) {
  const { notify, fail } = ctx;
  const built = useMemo(() => TEMPLATES.map((t) => ({ t, p: templateProject(t.id) })), []);
  const [mine, setMine] = useState<UserTemplate[]>([]);
  const [name, setName] = useState(project.name === 'Untitled' ? '' : project.name);
  useEffect(() => {
    desktop.settingsGet().then((s) => setMine(s.templates ?? []), () => {});
  }, []);

  const store = async (list: UserTemplate[]) => {
    const s = await desktop.settingsSet({ templates: list });
    setMine(s.templates ?? []);
  };
  const saveMine = async () => {
    const n = cleanTemplateName(name);
    if (!n) return;
    const replacing = mine.some((t) => t.name.toLowerCase() === n.toLowerCase());
    try {
      await store(addUserTemplate(mine, { name: n, text: serializeProject({ ...project, name: 'Untitled' }), saved: new Date().toISOString() }));
      notify(`${replacing ? 'Updated' : 'Saved'} the template "${n}". It is under My templates when you start a new project.`);
    } catch (e) {
      fail(`Could not save the template: ${ipcMessage(e)}`);
    }
  };
  const pickMine = (t: UserTemplate) => {
    try {
      onPick(parseProject(t.text));
    } catch (e) {
      fail(`The template "${t.name}" could not be read: ${ipcMessage(e)}`);
    }
  };
  const removeMine = (t: UserTemplate) =>
    store(mine.filter((x) => x !== t))
      .then(() => notify(`Removed the template "${t.name}"`))
      .catch((e) => fail(`Could not remove the template: ${ipcMessage(e)}`));

  return (
    <Dialog title="New project" wide>
      <p className="hint">Pick a starting point. Each beat template puts four variations of the beat on patterns A to D, at its own tempo, with the factory kit.</p>
      <div className="templates" role="list" aria-label="Templates">
        {built.map(({ t, p }) => (
          <button key={t.id} role="listitem" className="template" onClick={() => onPick(templateProject(t.id))} title={t.about}>
            <PatternPreview pattern={p.patterns[0]} tracks={p.tracks} />
            <span className="template-name">{t.name}</span>
            <span className="template-about">{t.about} {Math.round(p.bpm)} BPM.</span>
          </button>
        ))}
      </div>
      <h3>My templates</h3>
      {mine.length === 0 ? (
        <p className="hint">None yet. Save a project you like to start from below, with its sounds, patterns, song and mixer settings.</p>
      ) : (
        <ul className="my-templates" aria-label="My templates">
          {mine.map((t) => (
            <li key={t.name}>
              <button className="template-open" onClick={() => pickMine(t)}>{t.name}</button>
              <span className="muted">{when(t.saved)}</span>
              <button className="small" aria-label={`Remove template ${t.name}`} title="Remove this template" onClick={() => removeMine(t)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="save-template">
        <label>
          Save this project as a template
          <input value={name} maxLength={60} placeholder="Template name" aria-label="Template name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveMine()} />
        </label>
        <button onClick={saveMine} disabled={!cleanTemplateName(name)}>Save template</button>
      </div>
      <div className="actions">
        <button onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  );
}

export function ShareDialog({ ctx, project, onClose, onOpenBeat }: {
  ctx: AppCtx;
  project: Project;
  onClose: () => void;
  /** Open a beat from a code (the caller asks about unsaved changes first). */
  onOpenBeat: (code: string) => void;
}) {
  const { notify, fail } = ctx;
  const [code, setCode] = useState('');
  const [replaced, setReplaced] = useState<string[]>([]);
  const [pasted, setPasted] = useState('');
  useEffect(() => {
    let live = true;
    encodeBeat(project).then(
      (r) => {
        if (!live) return;
        setCode(r.code);
        setReplaced(r.replaced);
        (window as any).__lastShare = r;
      },
      (e) => fail(`Could not make a beat code: ${ipcMessage(e)}`),
    );
    return () => {
      live = false;
    };
  }, [project, fail]);

  const copy = (text: string, what: string) => copyText(text).then(() => notify(`${what} copied. Paste it into a message to send it.`), (e) => fail(ipcMessage(e)));
  const saveFile = async () => {
    try {
      const path = await desktop.saveBeat(project.name.replace(/[\\/:*?"<>|]/g, '_') || 'beat', code);
      if (path) notify(`Saved the beat file ${path}`);
    } catch (e) {
      fail(`Could not save the beat file: ${ipcMessage(e)}`);
    }
  };
  const found = findBeatCode(pasted);

  return (
    <Dialog title="Share a beat" wide>
      <p>
        Anyone with Ba-da-boom can open this beat: all patterns, the song, tempo, swing and every track's sound settings.
        Factory and drum machine kit sounds come along by name.
      </p>
      {replaced.length > 0 && (
        <p className="warn">
          {replaced.length === 1 ? 'Track' : 'Tracks'} {replaced.join(', ')} {replaced.length === 1 ? 'uses a sample' : 'use samples'} you imported, which can't go in a code.
          {replaced.length === 1 ? ' It plays' : ' They play'} the factory sound instead. To send your own samples too, save the project and send its folder.
        </p>
      )}
      <textarea className="beat-code" readOnly value={code || 'Making the code…'} aria-label="Beat code" rows={4} onFocus={(e) => e.currentTarget.select()} />
      <p className="hint">{code ? `${code.length.toLocaleString()} characters.` : ''} The link opens Ba-da-boom straight away where it is installed; the code can be pasted into Share a beat on any copy.</p>
      <div className="share-actions">
        <button className="primary" disabled={!code} onClick={() => copy(code, 'Beat code')}>Copy code</button>
        {!inPlugin && <button disabled={!code} onClick={() => copy(beatLink(code), 'Beat link')}>Copy link</button>}
        <button disabled={!code} onClick={saveFile}>Save as beat file…</button>
      </div>
      <h3>Open a beat someone sent you</h3>
      <textarea
        className="beat-paste"
        value={pasted}
        placeholder="Paste a beat code or link here (it starts with BDB1- or badaboom://)"
        aria-label="Paste a beat code"
        rows={3}
        onChange={(e) => setPasted(e.target.value)}
      />
      <p className="hint">A .bdbeat file opens with Open (Ctrl+O), or by double-clicking it.</p>
      <div className="actions">
        <button onClick={onClose}>Close</button>
        <button className="primary" disabled={!found} onClick={() => { onClose(); onOpenBeat(pasted); }}>Open beat</button>
      </div>
    </Dialog>
  );
}
