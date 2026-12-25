// Small pictures of a position, and the top of the Learn and Progress pages that shows a big one.

import * as chess from '../engine/index.js';
import { emptyBoardSVG } from './board_art.js';
import { pieceId, themeNow } from './look.js';

/** A picture of a position, seen from `side`. `marks` are squares to colour in: [square, colour]. */
export function miniBoardSVG(fen, side, marks = [], theme = themeNow()) {
  const at = square => {
    const file = chess.fileOf(square);
    const row = chess.rowOf(square);
    const [x, y] = side ? [7 - file, row] : [file, 7 - row];
    return `x="${x * 100}" y="${y * 100}" width="100" height="100"`;
  };
  const squares = marks.map(([square, colour]) => `<rect ${at(square)} fill="${colour}"/>`);
  const pieces = [];
  chess.forEachPiece(new chess.Position(fen), (square, piece) =>
    pieces.push(`<use href="#${pieceId(piece)}" ${at(square)}/>`),
  );
  const board = emptyBoardSVG(theme, side, { hasCoordinates: false, isSmall: true });
  return `<svg class="mini" viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg">${board}${squares.join('')}${pieces.join('')}</svg>`;
}

/** One board, one headline and one thing to do. `kicker` is a small line above the headline. */
export const heroHTML = ({ picture, kicker = '', title, text, buttons }) =>
  `<div class="hero"><div class="stage"><div class="s-board">${picture}</div><section class="coach"><div class="ttl">${kicker && `<p class="kick">${kicker}</p>`}<h1>${title}</h1></div><div class="pan"><div class="ans">${text}</div><div class="acts">${buttons}</div></div></section></div></div>`;
