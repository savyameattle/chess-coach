// Is there something for you to win right now?

import * as chess from '../engine/index.js';
import { facts } from './facts.js';
import { isRecapture, lineGain, positionAfter } from './lines.js';
import { bareKing, givesCheck, hasMajor, piecesOf, totalPoints } from './position.js';
import { MATE_SOON, mateIn } from './score.js';
import { gainStory, story } from './stories.js';
import { confirmMotifs, TACTICAL } from './tricks.js';
import { andList, nameAt, pieceOn, typeName } from './words.js';

/**
 * @typedef {Object} Chance
 * @property {string} kind 'mate', 'recapture', 'promo' (your pawn becomes a queen), 'through' (a pawn will get there soon),
 *     'motif' (a trick such as a fork) or 'material' (something falls, without a name for how).
 * @property {number=} mateIn For 'mate': how many moves it takes.
 * @property {boolean=} startsQuietly For 'mate': the first move isn't a check, so it is easy to overlook.
 * @property {Object=} motif The trick behind it, if it has a name.
 * @property {Story} story The best line acted out on the board.
 */

export const QUIET_MATE = "It isn't a check. It takes away the squares their king could run to.";

/** Returns the biggest Chance in the best move, or null. */
export function findChance(pos, side, analysis, bestMove) {
  const line = analysis.pv && analysis.pv.length ? analysis.pv : [analysis.move];
  const chance = nameChance(pos, side, analysis, bestMove, line);
  if (chance) chance.story = chanceStory(pos, side, bestMove, line);
  return chance;
}

function nameChance(pos, side, analysis, bestMove, line) {
  const tricks = confirmMotifs(chess.motifs(pos, bestMove), pos, line, side);
  const motif = chess.topMotif(tricks.filter(trick => TACTICAL.has(trick.type)));
  const mate = mateIn(analysis.score);
  // Checkmate beats everything, even an obvious take-back.
  if (mate > 0 && mate <= MATE_SOON) {
    // Against a king on its own, the plan teaches the method instead: see boxPlan.
    if (mate > 1 && bareKing(pos, side ^ 1) && hasMajor(pos, side)) return null;
    return { kind: 'mate', mateIn: mate, motif, startsQuietly: !givesCheck(pos, bestMove) };
  }
  const from = chess.moveFrom(bestMove);
  const to = chess.moveTo(bestMove);
  if (isRecapture(pos, bestMove) && chess.captureGain(pos, from, to, false) >= 100) return { kind: 'recapture' };
  if (chess.promotionOf(bestMove)) return { kind: 'promo' };
  if (motif) return { kind: 'motif', motif };
  if (analysis.score < 150 || lineGain(pos, line, side, 8) < 2) return null;

  const { promo, got, lost } = story(pos, line, { you: side, want: 'win', max: 8 });
  if (promo !== 'you' || totalPoints(got) - totalPoints(lost) >= 2) return { kind: 'material' };
  // All it wins is a new queen, later on. If this move is a pawn move, the plan explains it better.
  return chess.typeAt(pos, from) !== chess.PAWN && !bareKing(pos, side ^ 1) ? { kind: 'through' } : null;
}

function chanceStory(pos, side, bestMove, line) {
  const { wins, ...acted } = gainStory(pos, line, side);
  const [firstFact] = facts(pos, bestMove, line);
  if (!wins && firstFact) acted.steps[0].short = firstFact.short;
  return { ...acted, base: pos.clone(), kind: 'good' };
}

/** Says what the chance is, without naming the move. Not for 'material', which has nothing more to say. */
export function chanceText(pos, side, chance, bestMove) {
  const from = chess.moveFrom(bestMove);
  switch (chance.kind) {
    case 'through':
      return 'One of your pawns can get through and become a queen. Clear the way for it.';
    case 'promo':
      return (
        `Your pawn on ${chess.squareName(from)} is one step from the last row, where it becomes a ` +
        `${typeName(chess.promotionOf(bestMove))}.`
      );
    case 'recapture':
      return `Their ${pieceOn(pos, chess.moveTo(bestMove))} just captured, and you can capture it in return.`;
    case 'mate':
      return chance.mateIn > 1
        ? `That forces checkmate in ${chance.mateIn} moves.` + (chance.startsQuietly ? ` ${QUIET_MATE}` : '')
        : "That's checkmate.";
    default:
      return trickText(pos, side, chance.motif, bestMove);
  }
}

function trickText(pos, side, motif, bestMove) {
  const mover = nameAt(pos, chess.moveFrom(bestMove));
  const after = positionAfter(pos, [pos.uci(bestMove)]);
  const [first, second, third] = (motif.squares || []).map(square => nameAt(after, square));
  switch (motif.type) {
    case 'fork': {
      const targets = motif.squares.slice(1).map(square => nameAt(after, square));
      const isOneOfTwo = piecesOf(pos, side).filter(square => nameAt(pos, square) === mover).length > 1;
      return `${isOneOfTwo ? `One of your ${mover}s` : `Your ${mover}`} can attack their ${andList(targets)} at the same time.`;
    }
    case 'pin':
      return `Your ${mover} can pin their ${second} to their ${third}.`;
    case 'skewer':
      return (
        `Their ${second} and ${third} are on the same line. Attack along it: when the ${second} moves, ` +
        `you take the ${third}.`
      );
    case 'discovered':
      return `Moving your ${mover} would uncover an attack from your ${first}.`;
    case 'discheck':
    case 'doublecheck':
      return `Moving your ${mover} would uncover an attack from your ${first} on their king.`;
    case 'defender':
      return 'Only one piece protects something of theirs. Take that protector, then take what it was protecting.';
    case 'wins': {
      const target = motif.squares[0];
      return `Their ${pieceOn(pos, target)} isn't defended enough. You can win it.`;
    }
    default:
      return 'You can win something. Look at checks and captures.';
  }
}
