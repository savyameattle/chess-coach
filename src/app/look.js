// The board colours, the sets of pieces, and light or dark.
// Everything is drawn as vectors, so it stays sharp at any size.

import * as chess from '../engine/index.js';
import { $ } from './browser.js';
import { DRAWN } from './pieces.js';
import { settings } from './settings.js';

/**
 * @typedef {Object} Theme
 * @property {string} id
 * @property {string} name
 * @property {string} light
 * @property {string} dark
 * @property {string=} pattern 'wood', 'marble' or 'hatch': see board_art.js.
 * @property {string=} lightGrain The colour of the grain or veins on the light squares.
 * @property {string=} darkGrain The same for the dark squares.
 * @property {string=} dot The dots that show where a piece can go, where the usual colour wouldn't show.
 * @property {string=} lastMove The same for the squares of the last move.
 */

export const THEMES = [
  { id: 'turquoise', name: 'Turquoise', light: '#cfe9e5', dark: '#4fb8b0' },
  { id: 'slate', name: 'Slate', light: '#e9ecf0', dark: '#8a9bb0' },
  { id: 'stone', name: 'Stone', light: '#eeeeec', dark: '#a6a6a1' },
  { id: 'forest', name: 'Forest', light: '#ebefec', dark: '#7d9587' },
  { id: 'graphite', name: 'Graphite', light: '#dcdddf', dark: '#74777d' },
  {
    id: 'walnut',
    name: 'Walnut',
    light: '#e3cdab',
    dark: '#a87b52',
    pattern: 'wood',
    lightGrain: '#a9793f',
    darkGrain: '#5f3817',
    lastMove: 'rgba(120,52,14,.36)',
  },
  {
    id: 'marble',
    name: 'Marble',
    light: '#f2f3f4',
    dark: '#97a3af',
    pattern: 'marble',
    lightGrain: '#a9b1b8',
    darkGrain: '#eef3f7',
  },
  { id: 'news', name: 'Printed', light: '#fbfbfa', dark: '#fbfbfa', pattern: 'hatch' },
  {
    id: 'night',
    name: 'Night',
    light: '#9aa1b0',
    dark: '#666e80',
    dot: 'rgba(255,255,255,.36)',
    lastMove: 'rgba(44,203,192,.42)',
  },
];

export const themeNow = () => THEMES.find(theme => theme.id === settings.theme) || THEMES[0];

/** The sets of pieces. `box` is the part of the drawing to show, which leaves the same margin in every set. */
export const PIECE_SETS = {
  meridian: { name: 'Meridian', box: '-3 -2.500 70 70', hasRoundLines: true },
  gnome: { name: 'Gnome', box: '-20 -10 1040 1040' },
  chessnut: { name: 'Chessnut', box: '-12 -6 824 824' },
  material: { name: 'Material', box: '-1.500 -1.200 27 27', hasRoundLines: true },
};

if (!PIECE_SETS[settings.pieces]) settings.pieces = 'meridian';

/** Puts every piece of every set on the page once. The boards then point to them. */
export function definePieces() {
  const symbols = Object.entries(PIECE_SETS).flatMap(([set, { box, hasRoundLines }]) =>
    Object.entries(DRAWN[set]).map(([piece, drawing]) => {
      const lines = hasRoundLines ? ' stroke-linecap="round" stroke-linejoin="round"' : '';
      // To save space, the drawings say I for ink and W for white.
      const coloured = drawing.replace(/"I"/g, '"#121c26"').replace(/"W"/g, '"#fff"');
      return `<symbol id="pc-${set}-${piece}" viewBox="${box}"><g${lines}>${coloured}</g></symbol>`;
    }),
  );
  $('#defs-in').innerHTML = symbols.join('');
}

/** The id of a piece in the set you've chosen: "pc-meridian-wn". */
export const pieceId = piece =>
  `pc-${settings.pieces}-${chess.sideOf(piece) ? 'b' : 'w'}${' pnbrqk'[chess.typeOf(piece)]}`;

export const pieceSVG = piece => `<svg viewBox="0 0 90 90"><use href="#${pieceId(piece)}"/></svg>`;

const deviceIsDark = matchMedia('(prefers-color-scheme: dark)');
const pageTheme = document.documentElement.getAttribute('data-theme'); // set when the page around the app has a theme of its own

/** Makes the page light or dark. */
export function applyLightOrDark() {
  const isAutoDark = pageTheme === 'dark' || (pageTheme !== 'light' && deviceIsDark.matches);
  const isDark = settings.ui === 'dark' || (settings.ui === 'auto' && isAutoDark);
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
}

deviceIsDark.addEventListener('change', applyLightOrDark);
