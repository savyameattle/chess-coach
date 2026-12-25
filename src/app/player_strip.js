// The strips above and below the board: who's playing, what they've captured and their clock, or the arrows to step through a game.

import * as chess from '../engine/index.js';
import { andList, escapeHtml } from '../coach/words.js';
import { I } from './icons.js';
import { pieceSVG } from './look.js';

/** What each side starts with, by type. */
const FULL_SET = { [chess.PAWN]: 8, [chess.KNIGHT]: 2, [chess.BISHOP]: 2, [chess.ROOK]: 2, [chess.QUEEN]: 1 };

/** `subtitle`, `captured` and `clock` are HTML. */
export function playerHTML({ name, side, subtitle, captured = '', clock = '', canChange = false }) {
  const label = canChange
    ? `<button class="nm" data-sheet="bot" title="Change opponent">${name}</button>`
    : `<span class="nm">${name}</span>`;
  return `<div class="pl"><i class="disc ${side ? 'b' : ''}" title="${side ? 'Black' : 'White'}"></i>${label}<span class="sub">${subtitle}</span>${captured}${clock}</div>`;
}

/** What `side` has captured, and by how many points it's ahead. */
export function capturedHTML(game, pos, side) {
  // Another starting position doesn't say what was captured before it.
  const types = game.fen0 === chess.START ? capturedBy(pos, side) : [];
  const lead = chess.material(pos, side) - chess.material(pos, side ^ 1);
  const title =
    (types.length ? `Captured ${countEach(types)}. ` : '') +
    'Points: pawn 1, knight or bishop 3, rook 5, queen 9.' +
    (lead > 0 ? ` Ahead by ${lead}.` : '');
  const pieces = types.map(type => pieceSVG(chess.pieceCode(type, side ^ 1)));
  return `<span class="took" title="${escapeHtml(title)}">${pieces.join('')}${lead > 0 ? `<b>+${lead}</b>` : ''}</span>`;
}

/** The enemy pieces missing from the board, biggest first. A pawn that became a piece isn't missing. */
function capturedBy(pos, side) {
  const missing = { ...FULL_SET };
  chess.forEachPiece(pos, (square, piece) => {
    const type = chess.typeOf(piece);
    if (chess.sideOf(piece) === side || type === chess.KING) return;
    missing[missing[type] > 0 ? type : chess.PAWN]--;
  });
  const biggestFirst = [chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT, chess.PAWN];
  return biggestFirst.flatMap(type => Array(Math.max(0, missing[type])).fill(type));
}

/** "1 rook, 2 knights and 3 pawns" */
function countEach(types) {
  return andList(
    [...new Set(types)].map(type => {
      const count = types.filter(other => other === type).length;
      return `${count} ${chess.PIECE_NAMES[type]}${count > 1 ? 's' : ''}`;
    }),
  );
}

/** The arrows that step through a game. `extra` is HTML for one more button. */
export function stepperHTML({ label, isFirst, isLast, extra }) {
  const arrow = (way, name, icon, isDisabled) =>
    `<button data-go2="${way}" aria-label="${name}" ${isDisabled ? 'disabled' : ''}>${icon}</button>`;
  return `<div class="nv">${arrow('prev', 'Previous move', I.prev, isFirst)}<span>${label}</span>${arrow('next', 'Next move', I.next, isLast)}${extra}</div>`;
}
