// Questions about the game being played that many files ask.

import * as chess from '../engine/index.js';
import { opponentOf } from '../coach/levels.js';
import { positionAt } from '../coach/lines.js';
import { game, pos } from './state.js';

/** What `game.explaining` is when the coach is showing what this practice game is about, and not a move. */
export const ABOUT_PRACTICE = -2;

export const opponent = () => opponentOf(game);
export const isPlaying = () => !!game && !game.over;
export const isYourTurn = () => isPlaying() && !game.isBusy && game.viewing === null && pos.turn === game.userColor;

/** Whether the move at this ply was the opponent's. The game may have started with Black to move. */
export const isTheirs = ply => (ply + new chess.Position(game.fen0).turn) % 2 !== game.userColor;

/** The ply of your first move. */
export const firstPly = () => (isTheirs(0) ? 1 : 0);

/** The last move on the board that's showing. */
export const shownPly = () => game.viewing ?? game.moves.length - 1;

/** The squares of the last move, to colour in: [from, to]. */
export function lastMoveOf(position) {
  const move = position.lastMove;
  return move ? [chess.moveFrom(move), chess.moveTo(move)] : null;
}

/** What the board should show now. */
export function shownPosition() {
  const position = game.viewing === null ? pos : positionAt(game.fen0, game.moves.slice(0, game.viewing + 1));
  return { pos: position, last: lastMoveOf(position) };
}

/** Undoing goes back to your last turn: past your move, and past their answer if they've given one. */
export const movesToUndo = () => (pos.turn === game.userColor ? 2 : 1);
export const canUndo = () => isPlaying() && game.moves.length - movesToUndo() >= firstPly();
