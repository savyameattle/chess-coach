// Draws an empty board, 800 units wide, with 100 for each square.
// Wood grain and marble veins are drawn as curves. A noise filter would be shorter, but turns blurry when it's scaled.

import { clamp } from '../coach/score.js';
import { oneDecimal } from './browser.js';

const HATCH_INK = '#6b6b69';

let boardCount = 0; // patterns and clips need an id that nothing else on the page has

/** `side` is the colour at the bottom. A small board leaves out the wood grain and marble veins. */
export function emptyBoardSVG(theme, side, { hasCoordinates, isSmall }) {
  const id = `tx${++boardCount}`;
  const dark = darkSquares();
  const light = `<rect width="800" height="800" fill="${theme.light}"/>`;
  const labels = hasCoordinates ? coordinatesSVG(theme, side) : '';
  return light + darkSquaresSVG(theme, dark, id, isSmall) + labels;
}

/** One path with all the dark squares. */
function darkSquares() {
  let path = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) if ((x + y) % 2) path += `M${x * 100} ${y * 100}h100v100h-100z`;
  }
  return path;
}

function darkSquaresSVG(theme, dark, id, isSmall) {
  if (theme.pattern === 'hatch') return hatchSVG(theme, dark, id);
  if (theme.pattern === 'marble' && !isSmall) return marbleSVG(theme, dark, id);
  const squares = `<path d="${dark}" fill="${theme.dark}"/>`;
  return theme.pattern === 'wood' && !isSmall ? squares + woodSVG(theme) : squares;
}

/** Slanted lines, like the board in an old chess book. */
function hatchSVG(theme, dark, id) {
  return `<defs><pattern id="${id}H" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="${theme.light}"/><rect width="2.600" height="10" fill="${HATCH_INK}"/></pattern></defs><path d="${dark}" fill="url(#${id}H)" stroke="${HATCH_INK}" stroke-width="1.500"/>`;
}

/** Letters along the bottom and numbers up the left side. */
function coordinatesSVG(theme, side) {
  const label = (x, y, anchor, isOnDark, text) => {
    const colour = isOnDark ? theme.light : theme.dark;
    const style =
      theme.pattern === 'hatch'
        ? `fill="#1d1d1f" stroke="${theme.light}" stroke-width="5" paint-order="stroke"`
        : `fill="${colour}" `;
    return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="14.500" font-weight="600" style="font-family:var(--ff)" ${style}>${text}</text>`;
  };
  let svg = '';
  for (let i = 0; i < 8; i++) {
    const file = side ? 7 - i : i;
    const row = side ? i : 7 - i;
    svg += label(i * 100 + 95, 794, 'end', (i + 7) % 2, 'abcdefgh'[file]);
    svg += label(6, i * 100 + 19, 'start', i % 2, row + 1);
  }
  return svg;
}

/** Random numbers that are the same every time, so the board always has the same grain. */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const LINES_PER_SQUARE = 11;

function woodSVG(theme) {
  const random = randomFrom(41);
  const grain = { light: { thin: '', wide: '' }, dark: { thin: '', wide: '' } };
  let tones = ''; // each square is a slightly different piece of wood
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const isDark = (x + y) % 2 === 1;
      const left = x * 100;
      const top = y * 100;
      const bend = (random() - 0.5) * 34;
      const lean = (random() - 0.5) * 14;
      const archAt = random() < 0.3 ? 20 + random() * 60 : null; // some have lines that part around a point
      const strength = oneDecimal(random() * 1.2) / 10;
      tones += `<path d="M${left} ${top}h100v100h-100z" fill="${isDark ? theme.darkGrain : theme.lightGrain}" opacity="${strength}"/>`;
      for (let i = 0; i < LINES_PER_SQUARE; i++) {
        const start = ((i + 0.15 + random() * 0.7) / LINES_PER_SQUARE) * 100;
        const line = grainLine({ left, top, start, lean, pull: pullAt(start, bend, archAt) });
        grain[isDark ? 'dark' : 'light'][i % 3 === 1 ? 'wide' : 'thin'] += line;
      }
    }
  }
  const lines = (path, colour, width, opacity) =>
    `<path d="${path}" fill="none" stroke="${colour}" stroke-width="${width}" opacity="${opacity}"/>`;
  return [
    tones,
    lines(grain.light.wide, theme.lightGrain, 5, 0.13),
    lines(grain.light.thin, theme.lightGrain, 1.3, 0.32),
    lines(grain.dark.wide, theme.darkGrain, 5.5, 0.14),
    lines(grain.dark.thin, theme.darkGrain, 1.4, 0.34),
  ].join('');
}

/** How far a line of the grain is pushed sideways. Lines near an arch are pushed away from it. */
function pullAt(start, bend, archAt) {
  if (archAt === null) return bend;
  const push = 13 * Math.exp(-Math.abs(start - archAt) / 22);
  return (start < archAt ? -push : push) + bend * 0.4;
}

function grainLine({ left, top, start, lean, pull }) {
  const x = offset => oneDecimal(left + clamp(offset, 1, 99)); // it never leaves its square
  return `M${x(start)} ${top}C${x(start + pull * 0.7)} ${top + 32} ${x(start + pull + lean * 0.5)} ${top + 66} ${x(start + lean)} ${top + 100}`;
}

function marbleSVG(theme, dark, id) {
  const random = randomFrom(77);
  const lines = (count, colour, width, opacity) =>
    `<path d="${veins(random, count)}" fill="none" stroke="${colour}" stroke-width="${width}" opacity="${opacity}"/>`;
  return [
    `<clipPath id="${id}d"><path d="${dark}"/></clipPath>`,
    lines(6, theme.lightGrain, '7', '.14'),
    lines(11, theme.lightGrain, '1.6', '.55'),
    `<g clip-path="url(#${id}d)"><path d="${dark}" fill="${theme.dark}"/>`,
    lines(6, theme.darkGrain, '8', '.18'),
    lines(12, theme.darkGrain, '1.700', '.6'),
    '</g>',
  ].join('');
}

/** Lines that wander from the top of the board to the bottom. */
function veins(random, count) {
  let path = '';
  for (let i = 0; i < count; i++) {
    let x = random() * 900 - 100;
    let y = -20;
    const drift = 40 + random() * 70;
    path += `M${oneDecimal(x)} ${y}`;
    while (y < 820) {
      const nextX = x + drift * (random() * 1.5 - 0.3);
      const nextY = y + 60 + random() * 90;
      const bendX = x + (random() - 0.5) * 90;
      path += `Q${oneDecimal(bendX)} ${oneDecimal((y + nextY) / 2)} ${oneDecimal(nextX)} ${oneDecimal(nextY)}`;
      x = nextX;
      y = nextY;
    }
  }
  return path;
}
