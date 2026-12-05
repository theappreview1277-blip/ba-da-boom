// The Flint logo: a spark burst with a cream drumstick tip at its centre, on a dark
// rounded square with a warm glow (the same family as Kore and Ember). build/icon.svg
// is the same drawing (scripts/make-icon.mjs turns it into the app and plugin icons).
import { useId } from 'react';

const BG = '#1c1416';
const GLOW = '#6b3420';
const TOP = '#ffb347';
const BOTTOM = '#f0503a';
const CREAM = '#fbe3c8';
const CX = 128;
const CY = 132;

// Spikes as [angle in degrees from straight up, length]: long and short in turn, a little
// uneven so it reads as a struck spark rather than a star.
const SPIKES: [number, number][] = [
  [0, 88], [40, 58], [80, 78], [122, 60], [160, 74], [200, 60], [240, 76], [282, 58], [320, 74],
];
const INNER = 36;

/** The burst's outline as an SVG path. */
function sparkPath(): string {
  const pt = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(CX + r * Math.sin(a)).toFixed(1)} ${(CY - r * Math.cos(a)).toFixed(1)}`;
  };
  const parts: string[] = [];
  SPIKES.forEach(([deg, len], i) => {
    const next = SPIKES[(i + 1) % SPIKES.length][0] + (i === SPIKES.length - 1 ? 360 : 0);
    parts.push(`${i ? 'L' : 'M'}${pt(deg, len)}`, `L${pt((deg + next) / 2, INNER)}`);
  });
  return `${parts.join(' ')} Z`;
}
const SPARK = sparkPath();

/** The whole drawing as SVG markup; ids are suffixed so several logos on a page don't clash. */
function body(id: string): string {
  return (
    `<defs>` +
    `<radialGradient id="glow${id}" cx="${CX}" cy="${CY + 8}" r="150" gradientUnits="userSpaceOnUse"><stop offset="0.1" stop-color="${GLOW}"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="fire${id}" x1="0" y1="${CY - 86}" x2="0" y2="${CY + 76}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${TOP}"/><stop offset="1" stop-color="${BOTTOM}"/></linearGradient>` +
    `</defs>` +
    `<rect width="256" height="256" rx="56" fill="${BG}"/>` +
    `<rect width="256" height="256" rx="56" fill="url(#glow${id})"/>` +
    `<path d="${SPARK}" fill="url(#fire${id})" stroke="url(#fire${id})" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="${CX}" cy="${CY}" r="17" fill="${CREAM}"/>`
  );
}

export function Logo({ size = 24, title }: { size?: number; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      className="logo"
      width={size}
      height={size}
      viewBox="0 0 256 256"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: body(id) }}
    />
  );
}

/** The logo as SVG text, for the icon files and the start-up splash. */
export const logoSvg = (size = 256) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256">${body('')}</svg>\n`;
