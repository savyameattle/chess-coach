// The named tricks the engine finds in a move ("motifs"): forks, pins, discovered attacks and so on.

import { lineWalk } from './lines.js';
import { escapeHtml } from './words.js';

export const TACTICAL = new Set([
  'mate',
  'backrank',
  'doublecheck',
  'fork',
  'discheck',
  'discovered',
  'skewer',
  'pin',
  'defender',
  'wins',
]);

// These only matter if they win something.
const WINS_MATERIAL = new Set(['fork', 'skewer', 'pin', 'discovered', 'defender', 'wins']);

/**
 * The engine says a trick as something the move does: "attacks their king and their rook on a8 at the same time".
 * Turns that into a sentence, with "their" and "your" swapped if it is the opponent's move (`isTheirs`).
 */
export function motifSays(trick, isTheirs) {
  const swap = { their: 'your', your: 'their', you: 'they' };
  let text = `it ${trick.text}`;
  if (/mate$/.test(trick.text)) text = `it's ${trick.type === 'backrank' ? 'checkmate on the back row' : trick.text}`;
  return escapeHtml(isTheirs ? text.replace(/\b(their|your|you)\b/g, word => swap[word]) : text);
}

/** The squares a trick claims to win something on. */
export function motifTargets(trick) {
  const squares = trick.squares || [];
  if (trick.type === 'wins') return [squares[0]];
  if (trick.type === 'defender') return [squares[1]];
  return squares.slice(1);
}

/** Drops every trick that claims to win something, unless the engine's own line really takes one of its targets. */
export function confirmMotifs(tricks, pos, line, side) {
  if (!tricks.some(trick => WINS_MATERIAL.has(trick.type))) return tricks;
  const { gain, took } = lineWalk(pos, line, side, 8);
  return tricks.filter(trick => {
    if (!WINS_MATERIAL.has(trick.type)) return true;
    if (trick.type === 'pin' && /to the king$/.test(trick.text)) return gain >= 0; // a fact, even if it wins nothing
    return gain >= 2 && motifTargets(trick).some(square => took.includes(square));
  });
}
