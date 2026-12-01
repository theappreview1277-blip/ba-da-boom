// A small picture of a pattern's beat: one row per playing track, its first bar's steps lit in the
// track's colour, so pattern buttons show what they play before they are clicked.
import { memo, type ReactElement } from 'react';
import type { Pattern, Track } from '../model/types';
import { trackColor } from './colors';

const COLS = 16;

export const PatternPreview = memo(function PatternPreview({ pattern, tracks }: { pattern: Pattern; tracks: Track[] }) {
  const rects: ReactElement[] = [];
  // Only the tracks that play in this pattern get a row, so a beat on a 16-track kit still
  // shows its hits large enough to read; at least 4 rows keep a lone track from filling it.
  let row = 0;
  tracks.forEach((t, index) => {
    const lane = pattern.lanes[t.id];
    if (!lane) return;
    // Lanes of other lengths are fitted to 16 columns, so a whole lane is shown either way.
    const shown = Math.min(lane.length, COLS);
    let lit = false;
    for (let i = 0; i < shown; i++) {
      if (!lane.steps[i]?.on) continue;
      const x = Math.floor((i * COLS) / shown);
      rects.push(<rect key={`${index}:${i}`} x={x * 2} y={row} width={2} height={1} fill={trackColor(index)} />);
      lit = true;
    }
    if (lit) row++;
  });
  const rows = Math.max(row, 4);
  return (
    <svg className="pattern-preview" viewBox={`0 0 ${COLS * 2} ${rows}`} preserveAspectRatio="none" aria-hidden="true" data-hits={rects.length}>
      {rects}
    </svg>
  );
});
