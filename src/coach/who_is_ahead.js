// "Who's winning?" and "How bad is it?" The pieces, the score, and what explains the gap between the two.

import * as chess from '../engine/index.js';
import { positionAfter } from './lines.js';
import { homeMinors, passedPawns, piecesOf, totalPoints } from './position.js';
import { yourLoss, yourWin } from './results.js';
import { itIs, mateIn, standing } from './score.js';
import { story } from './stories.js';
import { capitalise, countPieces, oneOrMany, paragraphs } from './words.js';

/** The pieces each side has that the other doesn't, most valuable first: { you: [ROOK], they: [KNIGHT, PAWN] }. */
export function pieceGap(pos, side) {
  const extra = (owner, other) => {
    const count = (who, type) => piecesOf(pos, who).filter(square => chess.typeAt(pos, square) === type).length;
    return [chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT, chess.PAWN].flatMap(type =>
      Array(Math.max(0, count(owner, type) - count(other, type))).fill(type),
    );
  };
  return { you: extra(side, side ^ 1), they: extra(side ^ 1, side) };
}

/** How many points of pieces you are ahead, below 0 if you're behind. */
export const pointsAhead = gap => totalPoints(gap.you) - totalPoints(gap.they);

/** @return {Answer} */
export function whoIsAhead(context) {
  const { pos, side, analysis } = context;
  const mate = mateIn(analysis.score);
  if (mate) {
    const verdict = mate > 0 ? "You're winning. You can force checkmate." : "You're losing. They can force checkmate.";
    return { html: paragraphs(verdict) };
  }
  const gap = pieceGap(pos, side);
  const points = pointsAhead(gap);
  const say = [`${capitalise(itIs(standing(analysis.score)))}.`, comparePieces(gap, points)];
  // The other reasons, when the pieces don't tell the whole story.
  const unexplained = analysis.score / 100 - points;
  const reasons = Math.abs(unexplained) >= 0.8 ? otherReasons(context, unexplained > 0) : [];
  if (reasons.length) {
    const start = `It's ${unexplained > 0 ? 'better' : 'worse'} than the pieces suggest`;
    say.push(`${start}: ${reasons.slice(0, 2).join('. Also, ')}.`);
  }
  return { html: paragraphs(say.join(' ')) };
}

function comparePieces({ you, they }, points) {
  if (!you.length && !they.length) return 'You both have the same pieces.';
  const inPoints = `${Math.abs(points)} ${oneOrMany(Math.abs(points), 'point', 'points')}`;
  if (!you.length) return `They have ${countPieces(they)} more than you do. That puts you ${inPoints} down.`;
  const them = they.length ? `, and they have ${countPieces(they)} more` : ' than they do';
  const total = points ? `That puts you ${inPoints} ${points > 0 ? 'up' : 'down'}.` : 'That evens out.';
  return `You have ${countPieces(you)} more${them}. ${total}`;
}

/** Why the position is better (or worse) for you than the pieces suggest. */
function otherReasons({ pos, side, analysis }, isBetter) {
  const reasons = [];
  const owner = isBetter ? side : side ^ 1;
  const other = owner ^ 1;
  const whose = isBetter ? 'your' : 'their';
  const acted = story(pos, analysis.pv || [], { you: side, want: isBetter ? 'win' : 'lose' });
  if (isBetter && acted.result && acted.net > 0) {
    reasons.push(`it's your move, and ${yourWin(acted.result).replace(/\.$/, '')}`);
  }
  if (!isBetter && acted.result && acted.net < 0) {
    reasons.push(`${yourLoss(acted.result).replace(/\.$/, '')} over the next few moves`);
  }
  if (chess.gamePhase(pos) === 'opening' && homeMinors(pos, other).length - homeMinors(pos, owner).length >= 2) {
    reasons.push(`more of ${whose} pieces are in play`);
  }
  const farPawns = who => passedPawns(pos, who).filter(square => chess.rowFromHome(square, who) >= 4);
  const [runner, ...others] = farPawns(owner);
  if (runner !== undefined && 1 + others.length > farPawns(other).length) {
    reasons.push(`${whose} passed pawn on ${chess.squareName(runner)} can run for a new queen`);
  }
  return reasons;
}

/** How things stand after a mistake of yours. */
export function howBadIsIt({ pos, side }, record) {
  const gap = pieceGap(positionAfter(pos, [record.uci]), side);
  const isMated = mateIn(record.sa) < 0;
  let start = '';
  if (isBadlyLost(record)) start = isMated || record.sa < -700 ? 'Only if they slip up. ' : "Yes, but it's hard. ";
  const before = standing(record.sb);
  const now = itIs(standing(record.sa));
  let change = `${capitalise(now)}, the same as before.`;
  if (before === standing(record.sa) && record.sa > -150) start = 'Not very. ';
  if (before !== standing(record.sa)) {
    const was = itIs(before).replace("you're", 'you were').replace("it's", 'it was').replace('have', 'had');
    change = `Before that move ${was}. Now ${now}.`;
  }
  const more = [
    gap.you.length && `you have ${countPieces(gap.you)} more`,
    gap.they.length && `they have ${countPieces(gap.they)} more`,
  ];
  const pieces = more.filter(Boolean).join(' and ') || 'you both have the same pieces';
  let advice =
    'Keep playing. Look for checks and for anything of theirs that nothing protects, because one slip from them can turn it around.';
  if (isMated) advice = 'They have a way to checkmate you if they see it. Watch every check.';
  if (record.sa > -150) advice = 'You can carry on without worrying about it.';
  return { html: paragraphs(`${start}${change} On the board right now ${pieces}.`, advice) };
}

/** After the move in `record` you're losing by a lot. */
export const isBadlyLost = record => mateIn(record.sa) < 0 || record.sa < -300;
