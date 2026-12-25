// Advice before you move: is something in danger, is there something to win, and if neither, what is the plan?

import * as chess from '../engine/index.js';
import { findChance } from './chance.js';
import { findDanger } from './danger.js';
import { findPlan } from './plan.js';
import { valueAt } from './position.js';

/**
 * @typedef {Object} Advice
 * @property {number} bestMove
 * @property {?Danger} danger See danger.js.
 * @property {?Chance} chance See chance.js. There can be a chance and a danger at the same time.
 * @property {?Plan} plan See plan.js. Only when there is no danger and no chance.
 */

/** Turns the engine's `analysis` (the result of its 'advise' job) into Advice for `side`, who is to move. */
export function advise(pos, side, analysis) {
  const bestMove = pos.fromUci(analysis.move);
  const chance = findChance(pos, side, analysis, bestMove);
  let danger = findDanger(pos, side, analysis, bestMove);
  if (danger && chance && winsMoreThanDanger(pos, danger, bestMove)) danger = null;
  const plan = danger || chance ? null : findPlan(pos, side, analysis, bestMove);
  return { bestMove, danger, chance, plan };
}

/** A piece of yours is attacked, but the best move simply wins one of theirs. Then that comes first. */
function winsMoreThanDanger(pos, danger, bestMove) {
  const from = chess.moveFrom(bestMove);
  const to = chess.moveTo(bestMove);
  if (danger.kind !== 'piece' || !chess.isCapture(bestMove) || !pos.board[to]) return false;
  if (chess.captureGain(pos, from, to, false) < 200) return false;
  return to === danger.from || from === danger.to || valueAt(pos, to) >= valueAt(pos, danger.to);
}
