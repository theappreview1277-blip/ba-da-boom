// The Code tab: the beat as Strudel code, code that plays, and code copied onto the grid.
import { useEffect, useMemo, useState } from 'react';
import { beatToCode, codeSounds, codeToGrid, CodeError, evalCode } from '../engine/strudel/code';
import { MAX_CODE, STEPS_PER_BAR, type Lane, type Pattern, type Project } from '../model/types';
import type { StrudelPattern } from '../engine/strudel/strudel';

interface Props {
  project: Project;
  pattern: Pattern;
  playing: boolean;
  /** Whether the code is what plays now. */
  playingCode: () => boolean;
  onCode: (code: string) => void;
  onPlay: (p: StrudelPattern) => Promise<void>;
  onStop: () => Promise<void>;
  onToGrid: (lanes: Record<string, Lane>, message: string) => void;
}

const EXAMPLE = `// Strudel code: each line is a layer, and the layers play together.
// Press Play code (Ctrl+Enter) to hear it, or From the beat to start from your pattern.
$: s("bd ~ ~ bd ~ ~ bd ~, ~ ~ sd ~")
$: s("hh*8").gain("0.6 0.3")
`;

export function CodeTool({ project, pattern, playing, playingCode, onCode, onPlay, onStop, onToGrid }: Props) {
  const code = project.code ?? '';
  const [error, setError] = useState<{ text: string; line: number } | null>(null);
  const [codeOn, setCodeOn] = useState(false);
  const sounds = useMemo(() => codeSounds(project), [project.tracks]); // eslint-disable-line react-hooks/exhaustive-deps

  // Whether the code still plays (a stop or a pattern switch ends it).
  useEffect(() => {
    setCodeOn(playing && playingCode());
    if (!playing) return;
    const id = window.setInterval(() => setCodeOn(playingCode()), 300);
    return () => window.clearInterval(id);
  }, [playing, playingCode]);

  const read = (): StrudelPattern | null => {
    try {
      const p = evalCode(code, sounds.aliases);
      setError(null);
      return p;
    } catch (e) {
      const err = e instanceof CodeError ? e : new CodeError(String((e as Error)?.message ?? e), 1, 1);
      setError({ text: `Line ${err.line}: ${err.message}`, line: err.line });
      return null;
    }
  };
  const play = async () => {
    const p = read();
    if (!p) return;
    await onPlay(p);
    setCodeOn(true);
  };
  const toGrid = () => {
    const p = read();
    if (!p) return;
    const longest = Math.max(...Object.values(pattern.lanes).map((l) => l.length));
    const bars = Math.max(1, Math.ceil(longest / STEPS_PER_BAR));
    const res = codeToGrid(p, project, bars);
    const parts = [`${res.hits} hit${res.hits === 1 ? '' : 's'} copied to ${pattern.name}`];
    if (res.moved) parts.push(`${res.moved} moved onto the nearest step`);
    if (res.unknown.length) parts.push(`no track plays ${res.unknown.slice(0, 3).join(', ')}${res.unknown.length > 3 ? ' …' : ''}`);
    onToGrid(res.lanes, parts.join('; '));
  };

  return (
    <div className="code-tool">
      <div className="code-bar">
        <button className={`small ${codeOn ? 'on' : ''}`} onClick={() => void play()} title="Play the code instead of the grid (Ctrl+Enter). While something plays, it takes over at the next bar">
          ▶ Play code
        </button>
        <button className="small" disabled={!playing} onClick={() => void onStop()} title="Stop (Space)">
          ■ Stop
        </button>
        <button
          className="small"
          onClick={() => {
            onCode(beatToCode(project, pattern));
            setError(null);
          }}
          title={`Write ${pattern.name} as Strudel code, one line per track (replaces the code here; Ctrl+Z brings it back)`}
        >
          From the beat
        </button>
        <button className="small" onClick={toGrid} title={`Write what the code plays onto ${pattern.name}'s grid (Ctrl+Z undoes it)`}>
          Copy to grid
        </button>
        {!code && (
          <button className="small link" onClick={() => onCode(EXAMPLE)} title="Start from a short example">
            Example
          </button>
        )}
        <span className="code-status" aria-live="polite">
          {codeOn ? 'Playing your code. Grid edits play again after Stop.' : ''}
        </span>
      </div>
      <textarea
        className={`code-edit ${error ? 'bad' : ''}`}
        aria-label="Strudel code"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        maxLength={MAX_CODE}
        placeholder={'s("kick ~ snare ~").fast(2)\n\nPress From the beat to see your pattern as code.'}
        value={code}
        onChange={(e) => onCode(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            void play();
          }
          // Tab indents instead of leaving the box.
          if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey) {
            e.preventDefault();
            const el = e.currentTarget;
            const at = el.selectionStart;
            onCode(code.slice(0, at) + '  ' + code.slice(el.selectionEnd));
            requestAnimationFrame(() => el.setSelectionRange(at + 2, at + 2));
          }
        }}
      />
      {error && (
        <p className="code-error" role="alert">
          {error.text}
        </p>
      )}
      <p className="hint code-sounds">
        Sounds: {sounds.names.map((n) => (n.short ? `${n.name} (${n.short})` : n.name)).join(', ') || 'none yet'}. Synths: sine, square, sawtooth, triangle,
        supersaw. The tempo is the project's BPM.
      </p>
    </div>
  );
}
