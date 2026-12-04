// The lane under the grid: one bar per step of the selected track, showing and
// editing its loudness (velocity), chance (probability), timing (microtiming),
// pitch (semitones on top of the track's) or filter (the step's own low-pass).
// Press and drag across the bars to draw; one drag is one undo step.
import { useRef } from 'react';
import type { StepLane as LaneKind } from '../main/ipc';
import { STEP_PITCH_RANGE, stepCutoff, type Lane, type Step } from '../model/types';
import type { GridPage } from './Grid';

const KINDS: { id: LaneKind; label: string; title: string }[] = [
  { id: 'velocity', label: 'Loudness', title: 'How hard each step hits (velocity)' },
  { id: 'probability', label: 'Chance', title: 'Chance that each step plays (probability, seeded)' },
  { id: 'micro', label: 'Timing', title: 'Push each step early (down) or late (up), up to half a step' },
  { id: 'pitch', label: 'Pitch', title: `Tune each step up or down, up to ${STEP_PITCH_RANGE} semitones (two octaves)` },
  { id: 'filter', label: 'Filter', title: 'Close each step\'s low-pass filter (down) to make it darker; the top leaves the sound open' },
];

/** Lanes drawn from the middle: below the line is negative. */
const bipolar = (kind: LaneKind) => kind === 'micro' || kind === 'pitch';

let gestures = 0;

/** The value a lane shows for a step, 0..1 (timing: -0.5..0.5, pitch: whole semitones). */
export const laneValue = (kind: LaneKind, s: Step): number => s[kind];

/** The bar height of a value, 0..1 (bipolar lanes: -0.5..0.5 from the middle). */
const barOf = (kind: LaneKind, v: number) => (kind === 'pitch' ? v / (2 * STEP_PITCH_RANGE) : v);

/** A pointer height (0 = bottom, 1 = top) as the step value: whole percent, or whole semitones for pitch. */
export function valueAt(kind: LaneKind, y: number): number {
  const f = Math.max(0, Math.min(1, y));
  if (kind === 'pitch') return Math.round((f - 0.5) * 2 * STEP_PITCH_RANGE) || 0;
  const v = kind === 'micro' ? f - 0.5 : f;
  return Math.round(v * 100) / 100;
}

/** A step's value as the bar's tooltip says it. */
export function laneLabel(kind: LaneKind, v: number): string {
  if (kind === 'micro') return `${v > 0 ? '+' : ''}${Math.round(v * 100)}% step`;
  if (kind === 'pitch') return v === 0 ? 'track pitch' : `${v > 0 ? '+' : ''}${v} semitone${Math.abs(v) === 1 ? '' : 's'}`;
  if (kind === 'filter') return v >= 1 ? 'open' : `low-pass ${hz(stepCutoff(v))}`;
  return `${Math.round(v * 100)}%`;
}

const hz = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)} kHz` : `${Math.round(f)} Hz`);

export function StepLane({
  lane,
  page,
  kind,
  color,
  trackName,
  onKind,
  onSet,
}: {
  lane: Lane;
  page: GridPage;
  kind: LaneKind;
  color: string;
  trackName: string;
  onKind: (k: LaneKind) => void;
  onSet: (step: number, patch: Partial<Step>, gesture: string) => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const gesture = useRef<string | null>(null);

  const apply = (clientX: number, clientY: number) => {
    const el = area.current;
    if (!el || !gesture.current) return;
    const r = el.getBoundingClientRect();
    // Same columns as the grid: cells of page.cell pixels with 3 px gaps.
    const i = Math.floor((clientX - r.left) / (page.cell + 3));
    if (i < 0 || i >= page.steps) return;
    const step = page.start + i;
    const s = lane.steps[step];
    if (!s?.on || step >= lane.length) return;
    const v = valueAt(kind, 1 - (clientY - r.top) / r.height);
    if (v === laneValue(kind, s)) return;
    onSet(step, { [kind]: v } as Partial<Step>, gesture.current);
  };

  return (
    <div className="step-lane" style={{ ['--cols' as string]: page.steps, ['--cell-w' as string]: `${page.cell}px`, ['--track' as string]: color }}>
      <div className="step-lane-head">
        <div className="step-lane-kinds" role="radiogroup" aria-label="Step lane shows">
          {KINDS.map((k) => (
            <button key={k.id} role="radio" aria-checked={kind === k.id} className={`small ${kind === k.id ? 'on' : ''}`} title={k.title} onClick={() => onKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <div className="step-lane-hint">{trackName}: drag to draw</div>
      </div>
      <div
        className={`step-lane-bars ${kind}`}
        ref={area}
        role="group"
        aria-label={`${KINDS.find((k) => k.id === kind)!.label} of ${trackName}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          gesture.current = `lane:${kind}:${++gestures}`;
          apply(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (gesture.current && e.buttons & 1) apply(e.clientX, e.clientY);
        }}
        onPointerUp={() => (gesture.current = null)}
        onPointerCancel={() => (gesture.current = null)}
      >
        {Array.from({ length: page.steps }, (_, i) => {
          const step = page.start + i;
          const s = lane.steps[step];
          const live = !!s?.on && step < lane.length;
          const v = s ? laneValue(kind, s) : 0;
          const b = barOf(kind, v);
          const style = bipolar(kind)
            ? { bottom: b >= 0 ? '50%' : `${(0.5 + b) * 100}%`, height: `${Math.max(Math.abs(b) * 100, 1)}%` }
            : { bottom: 0, height: `${Math.max(b * 100, 2)}%` };
          return (
            <div key={step} className={`lane-slot ${live ? 'live' : ''}`} data-lane-step={step} title={live ? `Step ${step + 1}: ${laneLabel(kind, v)}` : undefined}>
              {live && <div className="lane-bar" style={style} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
