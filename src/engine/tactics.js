// Spotting tactics such as forks, pins and discovered attacks, and putting each one into words.

import { attackersOf, attacksFrom, captureGain, guaranteedGain, leastAttacker, threatOn } from './captures.js';
import { VALUE } from './evaluate.js';
import {
  firstPieceAlong,
  isCapture,
  isCastling,
  isEnPassant,
  KING,
  KING_STEPS,
  moveFrom,
  moveTo,
  PAWN,
  PIECE_NAMES,
  promotionOf,
  QUEEN,
  ROOK,
  rowOf,
  sideAt,
  slides,
  squareName,
  STEPS,
  typeAt,
  WHITE,
} from './rules.js';

const A_PIECE = 300; // anything worth more than this is a knight or better
const WORTH_IT = 150; // what a trick has to win to count, whatever they answer

// From the most to the least important. When a move does several things, the coach names the first.
const PRIORITY = [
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
  'promote',
  'check',
];

export const topMotif = found =>
  [...found].sort((a, b) => PRIORITY.indexOf(a.type) - PRIORITY.indexOf(b.type))[0] || null;

/**
 * The tricks in a move.
 * @param {Position} pos The position before it.
 * @param {number} move
 * @return {Array<{type: string, text: string, squares: Array<number>}>} `text` finishes the sentence "It …". `squares` are the
 *     pieces it's about, and are left out when the whole board is.
 */
export function motifs(pos, move) {
  const capture = isCapture(move) ? lookAtCapture(pos, move) : null;
  if (!pos.make(move)) return [];
  try {
    const mate = checkmateBy(pos, move);
    if (mate) return [mate];
    const isSafe = threatOn(pos, moveTo(move)) === 0 || checksUnattacked(pos, move);
    const found = [
      ...promotionBy(move),
      ...(isSafe ? forkBy(pos, move) : []),
      ...discoveredBy(pos, move),
      ...(isSafe ? pinsAndSkewersBy(pos, move) : []),
      ...(capture ? winBy(pos, move, capture) : []),
      ...(capture ? removedDefenderBy(pos, move, capture, isSafe) : []),
    ];
    const saysCheck = found.some(({ type }) => ['discheck', 'doublecheck', 'skewer', 'fork'].includes(type));
    if (pos.inCheck() && !saysCheck) found.push({ type: 'check', text: 'gives check' });
    return found;
  } finally {
    pos.unmake();
  }
}

// Everything below looks at the position after the move, except lookAtCapture. The side to move there is the one that has to answer.

const nameAt = (pos, sq) => PIECE_NAMES[typeAt(pos, sq)];
const nameAndSquare = (pos, sq) => `${nameAt(pos, sq)} on ${squareName(sq)}`;
const valueAt = (pos, sq) => VALUE[typeAt(pos, sq)];
const isTheirs = (pos, sq) => pos.board[sq] !== 0 && sideAt(pos, sq) === pos.turn;
const isProtected = (pos, sq) => attackersOf(pos, sq, pos.turn).length > 0;
const winsWhateverTheyDo = pos => guaranteedGain(pos, WORTH_IT) >= WORTH_IT;

/** What has to be known about a capture before it's made. */
function lookAtCapture(pos, move) {
  const side = pos.turn;
  const from = moveFrom(move);
  const to = moveTo(move);
  const isTheirPiece = sq => pos.board[sq] !== 0 && sideAt(pos, sq) !== side && typeAt(pos, sq) !== KING;
  const isHanging = sq => {
    const attacker = leastAttacker(pos.board, sq, side);
    return attacker >= 0 && captureGain(pos, attacker, sq, false) >= 200;
  };
  const last = pos.history[pos.history.length - 1];
  return {
    gain: captureGain(pos, from, to, isEnPassant(move)),
    taken: isEnPassant(move) ? PAWN : typeAt(pos, to),
    takesBack: !!last && last.taken !== 0 && moveTo(last.move) === to,
    // What the piece it takes was protecting, unless that could be taken anyway
    protectedPieces: isEnPassant(move) ? [] : attacksFrom(pos, to).filter(sq => isTheirPiece(sq) && !isHanging(sq)),
  };
}

const checksUnattacked = (pos, move) => pos.inCheck() && !isProtected(pos, moveTo(move));

function checkmateBy(pos, move) {
  if (!pos.inCheck() || pos.hasLegal()) return null;
  const king = pos.kings[pos.turn];
  const to = moveTo(move);
  const isBackRank =
    rowOf(king) === (pos.turn === WHITE ? 0 : 7) &&
    rowOf(to) === rowOf(king) &&
    !promotionOf(move) &&
    [ROOK, QUEEN].includes(typeAt(pos, to));
  return isBackRank ? { type: 'backrank', text: 'back-rank mate' } : { type: 'mate', text: 'checkmate' };
}

const promotionBy = move =>
  promotionOf(move) ? [{ type: 'promote', text: `turns the pawn into a ${PIECE_NAMES[promotionOf(move)]}` }] : [];

/** One piece that attacks two or more things worth taking. */
function forkBy(pos, move) {
  const to = moveTo(move);
  const isKing = sq => typeAt(pos, sq) === KING;
  const isTarget = sq =>
    isTheirs(pos, sq) &&
    (isKing(sq) || valueAt(pos, sq) > valueAt(pos, to) || (valueAt(pos, sq) >= A_PIECE && !isProtected(pos, sq)));
  const targets = attacksFrom(pos, to)
    .filter(isTarget)
    .sort((a, b) => isKing(b) - isKing(a));
  if (targets.length < 2 || !winsWhateverTheyDo(pos)) return [];
  const names = targets.map(sq => (isKing(sq) ? 'their king' : `their ${nameAndSquare(pos, sq)}`));
  const last = names.pop();
  return [
    { type: 'fork', text: `attacks ${names.join(', ')} and ${last} at the same time`, squares: [to, ...targets] },
  ];
}

/** A piece that moves out of the way of one behind it. */
function discoveredBy(pos, move) {
  if (isCastling(move)) return [];
  const from = moveFrom(move);
  const to = moveTo(move);
  const found = [];
  for (const step of KING_STEPS) {
    const slider = firstPieceAlong(pos.board, from, -step);
    const target = firstPieceAlong(pos.board, from, step);
    if (slider < 0 || target < 0 || slider === to) continue;
    if (isTheirs(pos, slider) || !isTheirs(pos, target) || !slidesAlong(pos, slider, step)) continue;
    const opens = `clears the way for your ${nameAndSquare(pos, slider)}`;
    const squares = [slider, target, to];
    if (typeAt(pos, target) === KING) {
      const isDouble = attacksFrom(pos, to).includes(target);
      found.push(
        isDouble
          ? { type: 'doublecheck', text: 'gives check with two pieces at once', squares }
          : { type: 'discheck', text: `${opens} to give check`, squares },
      );
    } else if (
      valueAt(pos, target) > valueAt(pos, slider) ||
      (valueAt(pos, target) >= A_PIECE && !isProtected(pos, target))
    ) {
      found.push({ type: 'discovered', text: `${opens} to attack their ${nameAndSquare(pos, target)}`, squares });
    }
  }
  return found;
}

const slidesAlong = (pos, sq, step) => slides(typeAt(pos, sq)) && STEPS[typeAt(pos, sq)].includes(step);

/** Two of their pieces on one line: the one in front can't move (a pin), or has to (a skewer). */
function pinsAndSkewersBy(pos, move) {
  const to = moveTo(move);
  const type = typeAt(pos, to);
  if (!slides(type)) return [];
  const found = [];
  for (const step of STEPS[type]) {
    const front = firstPieceAlong(pos.board, to, step);
    const back = front < 0 ? -1 : firstPieceAlong(pos.board, front, step);
    if (back < 0 || !isTheirs(pos, front) || !isTheirs(pos, back)) continue;
    const trick = pinOrSkewer(pos, to, front, back);
    if (trick) found.push({ ...trick, squares: [to, front, back] });
  }
  return found;
}

function pinOrSkewer(pos, attacker, front, back) {
  const worth = valueAt(pos, attacker);
  const frontValue = valueAt(pos, front);
  const backValue = valueAt(pos, back);
  if (typeAt(pos, back) === KING) {
    if (frontValue < A_PIECE) return null;
    return { type: 'pin', text: `pins their ${nameAndSquare(pos, front)} to their king` };
  }
  if (typeAt(pos, front) === KING) {
    if (typeAt(pos, back) === PAWN || !winsWhateverTheyDo(pos)) return null;
    return {
      type: 'skewer',
      text: `gives check, and when their king moves you can take their ${nameAndSquare(pos, back)}`,
    };
  }
  const canTakeBack = backValue > worth || !isProtected(pos, back);
  if (frontValue > backValue && frontValue > worth && canTakeBack && winsWhateverTheyDo(pos)) {
    return {
      type: 'skewer',
      text: `attacks their ${nameAt(pos, front)}, and when it moves you can take the ${nameAt(pos, back)} behind it`,
    };
  }
  if (backValue > frontValue && backValue > worth && frontValue >= A_PIECE) {
    return { type: 'pin', text: `pins their ${nameAndSquare(pos, front)} to their ${nameAt(pos, back)}` };
  }
  return null;
}

/** A capture that comes out ahead. Taking back what they just took isn't winning anything. */
function winBy(pos, move, { gain, taken, takesBack }) {
  if (gain < 200 || takesBack) return [];
  const to = moveTo(move);
  const verb = isProtected(pos, to) ? 'wins their' : 'takes a free';
  return [{ type: 'wins', text: `${verb} ${PIECE_NAMES[taken]} on ${squareName(to)}`, squares: [to] }];
}

/** A capture of the piece that was protecting something else. */
function removedDefenderBy(pos, move, { gain, protectedPieces }, isSafe) {
  if (gain <= -WORTH_IT) return [];
  const to = moveTo(move);
  const canBeTakenNow = sq => {
    if (!isTheirs(pos, sq) || valueAt(pos, sq) < A_PIECE) return false;
    const attacker = leastAttacker(pos.board, sq, pos.turn ^ 1);
    return attacker >= 0 && (attacker !== to || isSafe) && captureGain(pos, attacker, sq, false) >= 250;
  };
  const left = protectedPieces.find(canBeTakenNow);
  if (left === undefined) return [];
  return [
    { type: 'defender', text: `removes the protector of their ${nameAndSquare(pos, left)}`, squares: [to, left] },
  ];
}
