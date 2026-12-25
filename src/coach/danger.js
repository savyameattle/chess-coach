// Is something of yours in danger right now? Finds what your opponent would do if you did nothing about it.

import * as chess from '../engine/index.js';
import { takeBacks } from './lines.js';
import { givesCheck, hanging, valueAt } from './position.js';
import { MATE_SOON, mateIn } from './score.js';
import { lossStory, story } from './stories.js';
import { confirmMotifs, TACTICAL } from './tricks.js';

/**
 * @typedef {Object} Danger
 * @property {string} kind 'check' (you are in check now), 'mate' (they are about to checkmate you), 'promo' (a pawn is
 *     about to become a queen), 'piece' (they can take something) or 'idea' (a trick such as a fork).
 * @property {number} from The square of the piece you have to watch.
 * @property {number} to Where it wants to go. For 'piece' and 'check', this is the square of your piece.
 * @property {Object=} motif The trick behind it. For an 'idea' without a name, its type is 'quiet'.
 * @property {number=} mateIn For 'mate': how many moves it takes them.
 * @property {boolean=} hitsBack The best answer ignores the danger and makes a bigger threat.
 * @property {boolean=} isSideThreat It is real, but the engine would rather do something else first.
 * @property {Story=} story What happens if you ignore it, acted out. Not for 'check'.
 */

/** Returns the most urgent Danger, or null. */
export function findDanger(pos, side, analysis, bestMove) {
  const king = pos.kings[side];
  if (pos.inCheck()) return { kind: 'check', from: chess.attackersOf(pos, king, side ^ 1)[0], to: king };
  const yourMate = mateIn(analysis.score);
  if (yourMate > 0 && yourMate <= MATE_SOON) return null; // that beats any threat of theirs
  const danger = theirThreat(pos, side, analysis) || pieceToSave(pos, side, bestMove);
  if (danger) danger.hitsBack = hitsBack(pos, danger, bestMove);
  return danger;
}

/** The position if you could skip your turn: whatever is good for them there is a threat now. */
export function ifYouPass(pos) {
  const passed = pos.clone();
  passed.makeNull();
  return passed;
}

function theirThreat(pos, side, analysis) {
  const { threat } = analysis;
  if (!threat || !threat.move) return null;
  const line = threat.pv && threat.pv.length ? threat.pv : [threat.move];
  const passed = ifYouPass(pos);
  const move = passed.fromUci(threat.move);
  // Both scores are from the mover's side, so together they say how much worse off you'd be after skipping a turn.
  const cost = chess.evaluate(pos) + threat.score;
  const danger = move && nameThreat(passed, move, line, cost, mateIn(threat.score));
  if (!danger) return null;

  // Act it out. If the line doesn't actually cost you anything, it isn't a threat worth shouting about.
  const loss = lossStory(passed, line, side);
  const isQuiet = danger.motif && danger.motif.type === 'quiet';
  if (!loss || (isQuiet && !loss.mate && loss.net > -2)) return null;
  danger.story = Object.assign(loss, { base: ifYouPass(pos), kind: 'threat' });
  return danger;
}

function nameThreat(passed, move, line, cost, mate) {
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  if (mate > 0 && mate <= 3) return { kind: 'mate', from, to, mateIn: mate };

  const takesPiece = chess.isCapture(move) && !!passed.board[to];
  // A whole piece they can take for free is a danger even when you have a chance of your own at the same time.
  const winsPiece = takesPiece && chess.captureGain(passed, from, to, false) >= 280;
  if (cost < 150 && !(winsPiece && cost >= 0)) return null;
  if (chess.promotionOf(move)) return { kind: 'promo', from, to };

  const tricks = confirmMotifs(chess.motifs(passed, move), passed, line, passed.turn);
  const motif = chess.topMotif(tricks.filter(trick => TACTICAL.has(trick.type) && trick.type !== 'wins'));
  if (takesPiece) return { kind: 'piece', from, to, motif };
  if (motif) return { kind: 'idea', from, to, motif };
  // No named trick, but it still costs you a piece.
  return cost >= 300 ? { kind: 'idea', from, to, motif: { type: 'quiet', squares: [] } } : null;
}

/** Their favourite threat is elsewhere, but a whole piece of yours can be taken and the best move deals with it: say that. */
function pieceToSave(pos, side, bestMove) {
  const loose = hanging(pos, side);
  if (!loose) return null;
  pos.make(bestMove);
  const stillLoose = chess.threatOn(pos, loose.sq) >= 100;
  pos.unmake();
  if (stillLoose && chess.moveFrom(bestMove) !== loose.sq && chess.moveTo(bestMove) !== loose.by) return null;

  const passed = ifYouPass(pos);
  const capture = [chess.squareName(loose.by) + chess.squareName(loose.sq)];
  const line = capture.concat(takeBacks(passed, capture, loose.sq));
  const loss = story(passed, line, { you: side, want: 'lose', max: 5, all: true });
  if (!loss.result || loss.net >= 0) return null;
  return {
    kind: 'piece',
    from: loose.by,
    to: loose.sq,
    isSideThreat: true,
    story: Object.assign(loss, { base: ifYouPass(pos), kind: 'threat' }),
  };
}

/** Does the best move answer the danger with a check or an equally big capture, instead of dealing with it? */
function hitsBack(pos, danger, bestMove) {
  if (danger.kind !== 'piece' && danger.kind !== 'promo') return false;
  const to = chess.moveTo(bestMove);
  if (to === danger.from || (danger.kind === 'piece' && chess.moveFrom(bestMove) === danger.to)) return false;
  if (givesCheck(pos, bestMove)) return true;
  return danger.kind === 'piece' && chess.isCapture(bestMove) && valueAt(pos, to) >= valueAt(pos, danger.to);
}
