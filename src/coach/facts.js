// What a move does, as short facts the coach can turn into a sentence: it attacks their queen, it makes room for your bishop.
//
// Every fact is read off the board before and after the move, so it can't be wrong about what is attacked or protected.

import * as chess from '../engine/index.js';
import { isRecapture, lineGain, positionAfter } from './lines.js';
import { freedBy } from './move_category.js';
import {
  castleClear,
  CENTRE,
  dangers,
  mobility,
  pawnCanHit,
  piecesOf,
  rooksLinked,
  threatTargets,
  valueAt,
} from './position.js';
import { andList, FILES, nameAt, oneOrMany, pieceOn, typeName } from './words.js';

/**
 * @typedef {Object} Fact
 * @property {string} kind 'win', 'attack', 'protect' and so on. The coach picks facts by their kind.
 * @property {string} text A sentence without a full stop, starting with a small letter: "it takes back their knight".
 * @property {string} short A few words, to go next to an arrow: "takes back".
 */
const fact = (kind, text, short) => ({ kind, text, short });

/**
 * Lists what a move does, the most important first. `line` is the engine's line starting with this move, if there is one.
 * A piece that moves somewhere it can simply be taken has nothing good to say about it, so then the list is (nearly) empty.
 * @return {Array<Fact>}
 */
export function facts(pos, move, line) {
  const side = pos.turn;
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const type = chess.typeAt(pos, from);
  const after = positionAfter(pos, [pos.uci(move)]);
  const givesCheck = after.inCheck();
  if (givesCheck && !after.legal().length) return [fact('mate', "it's checkmate", 'checkmate')];

  const look = { pos, after, move, side, from, to, type };
  const answers = answerToCheck(look);
  if (chess.threatOn(after, to) >= 100 && !chess.isCapture(move)) {
    const isUncovered = givesCheck && !chess.attackersOf(after, after.kings[side ^ 1], side).includes(to);
    return isUncovered
      ? [...answers, fact('check', 'it opens the way for another piece to give check', 'check')]
      : answers;
  }

  const list = [];
  const add = (isTrue, kind, text, short) => {
    if (isTrue) list.push(fact(kind, text, short));
  };
  if (!chess.isCapture(move)) list.push(...answers);
  add(
    chess.isCastling(move),
    'castle',
    'it tucks your king away and brings the rook toward the middle',
    'king to safety',
  );
  if (chess.isCapture(move)) list.push(...captureFacts(look, line), ...answers);
  const newPiece = typeName(chess.promotionOf(move));
  add(chess.promotionOf(move), 'promo', `your pawn becomes a ${newPiece}`, `new ${newPiece}`);
  list.push(...attackAndDefence(look));
  add(givesCheck, 'check', 'it gives check', 'check');
  list.push(...workFacts(look), ...squareFacts(look));
  return list;
}

/** You were in check: how this move deals with it. An empty list if you weren't. */
function answerToCheck({ pos, move, side, to, type }) {
  if (!pos.inCheck()) return [];
  if (chess.isCapture(move) && chess.attackersOf(pos, pos.kings[side], side ^ 1).includes(to)) {
    return [fact('evade', 'it takes the piece that was giving check', 'out of check')];
  }
  if (type === chess.KING || chess.isCapture(move)) {
    return [fact('evade', 'it gets your king out of check', 'out of check')];
  }
  return [fact('evade', 'it blocks the check', 'blocks the check')];
}

/** Whether a capture takes back, wins something or trades. Says nothing about one that just loses the piece. */
function captureFacts({ pos, move, side, from, to, type }, line) {
  const name = pos.board[to] ? nameAt(pos, to) : 'pawn';
  const wins = fact('win', `it wins their ${name} on ${chess.squareName(to)}`, `wins their ${name}`);
  if (isRecapture(pos, move)) return [fact('back', `it takes back their ${name}`, 'takes back')];
  const gain = chess.captureGain(pos, from, to, chess.isEnPassant(move));
  if (gain >= 100) return [wins];
  if (gain <= -60) return [];
  // It looks like a trade, but the moves after it may win something: they can't afford to take back, or you get more later.
  const isInLine = line && line.length > 1 && line[0] === pos.uci(move);
  const winsLater = isInLine && lineGain(pos, line, side, 6) >= 2;
  const theyTakeBack = winsLater && line[1].slice(2, 4) === chess.squareName(to);
  if (winsLater && !theyTakeBack) return [wins];
  const andMore = theyTakeBack ? ' and wins more after that' : '';
  return [fact('trade', `it trades your ${typeName(type)} for their ${name}${andMore}`, `trades for the ${name}`)];
}

/** What the move attacks and what it saves, whichever is worth more first. */
function attackAndDefence(look) {
  const { pos, after, move, side, from, type } = look;
  const inDanger = dangers(pos, side);
  const list = [];
  if (inDanger.includes(from) && !chess.isCapture(move)) {
    list.push(fact('escape', `it gets your ${typeName(type)} out of danger`, 'out of danger'));
  }
  const { attack, target } = attackFact(look);
  const saved = inDanger.filter(
    square => square !== from && chess.sideAt(after, square) === side && chess.threatOn(after, square) < 100,
  );
  const attackFirst = attack && saved.length && valueAt(after, target) >= valueAt(after, saved[0]);
  if (attackFirst) list.push(attack);
  if (saved.length) list.push(savedFact(look, saved));
  const tricks = chess.motifs(pos, move);
  const pin = tricks.find(trick => trick.type === 'pin');
  if (pin) list.push(fact('pin', `it ${pin.text}`, `pins the ${nameAt(after, pin.squares[1])}`));
  if (attack && !attackFirst) list.push(attack);
  const uncovered = tricks.find(trick => trick.type === 'discovered');
  if (uncovered) {
    const [attacker, victim] = uncovered.squares.map(square => pieceOn(after, square));
    list.push(
      fact('uncover', `it opens the line for your ${attacker} to attack their ${victim}`, 'uncovers an attack'),
    );
  }
  return list;
}

/** The new attack this move makes, with the most valuable square it hits. Both are missing if there is none. */
function attackFact(look) {
  const { pos, after, move, to, type } = look;
  const targets = targetsOf(pos, move);
  if (targets.length) {
    const target = targets.reduce((best, square) => (valueAt(after, square) > valueAt(after, best) ? square : best));
    if (targets.some(square => offersTrade(after, to, square))) {
      return { attack: fact('attack', `it offers to trade ${typeName(type)}s`, 'offers a trade'), target };
    }
    const names = targets.slice(0, 2).map(square => pieceOn(after, square));
    return {
      attack: fact('attack', `it attacks their ${andList(names)}`, `attacks the ${nameAt(after, targets[0])}`),
      target,
    };
  }
  const joined = joinedAttack(look);
  if (!joined) return {};
  const { target, partner } = joined;
  return {
    attack: fact(
      'attack',
      `it joins your ${pieceOn(after, partner)} in attacking their ${pieceOn(after, target)}`,
      `attacks the ${nameAt(after, target)} again`,
    ),
    target,
  };
}

/** A second piece aimed at the same target, which can now really be taken. Returns { target, partner } or undefined. */
function joinedAttack({ pos, after, side, from, to }) {
  return chess
    .attacksFrom(after, to)
    .filter(target => after.board[target] && chess.sideAt(after, target) !== side)
    .filter(target => chess.typeAt(after, target) !== chess.KING && chess.threatOn(after, target) >= 100)
    .filter(target => !(chess.attacksFrom(pos, from).includes(target) && chess.threatOn(pos, target) >= 100))
    .map(target => ({
      target,
      partner: chess
        .attackersOf(after, target, side)
        .find(square => square !== to && chess.typeAt(after, square) !== chess.KING),
    }))
    .filter(({ partner }) => partner !== undefined)
    .sort((a, b) => valueAt(after, b.target) - valueAt(after, a.target))[0];
}

function savedFact({ pos, after, move, side }, saved) {
  const names = andList(saved.slice(0, 2).map(square => pieceOn(after, square)));
  const attackersIn = position => chess.attackersOf(position, saved[0], side ^ 1);
  let how = 'it protects your';
  if (attackersIn(after).length < attackersIn(pos).length) how = 'it blocks the attack on your';
  if (chess.isCapture(move)) how = 'it ends the threat to your';
  return fact('protect', `${how} ${names}`, `covers your ${nameAt(after, saved[0])}`);
}

/** What the move does for your other pieces, your king and your passed pawns. */
function workFacts({ pos, after, move, side, to, type }) {
  const list = [];
  const tags = chess.describe(pos, move);
  const isEndgame = chess.gamePhase(pos) === 'endgame';
  const file = FILES[chess.fileOf(to)];

  const [freed] = type === chess.PAWN && !isEndgame ? freedBy(pos, move, side) : [];
  if (freed !== undefined) {
    list.push(fact('free', `it opens a path for your ${pieceOn(after, freed)}`, `frees the ${nameAt(after, freed)}`));
  }
  if (!castleClear(pos, side) && castleClear(after, side)) {
    list.push(fact('clear', 'it clears the way to castle', 'clears the way to castle'));
  }
  if (tags.has('rookOpen')) {
    list.push(
      fact('open', `it puts the rook on the ${file}-file, which has no pawns in the way`, 'onto the open file'),
    );
  } else if (tags.has('rookSemiOpen')) {
    list.push(fact('open', `it points the rook at their pawn on the ${file}-file`, 'aims down the file'));
  }
  if (!isEndgame && !rooksLinked(pos, side) && rooksLinked(after, side)) {
    list.push(fact('link', 'it lets your two rooks protect each other', 'connects the rooks'));
  }
  const row = chess.rowFromHome(to, side);
  if (type === chess.PAWN && tags.has('passer') && row >= 3 && !chess.promotionOf(move)) {
    const steps = `${7 - row} ${oneOrMany(7 - row, 'step', 'steps')}`;
    list.push(fact('passer', `your passed pawn is now ${steps} from becoming a queen`, `${7 - row} to go`));
  }
  if (type === chess.KING && tags.has('kingActive')) {
    list.push(fact('king', 'it brings your king toward the action', 'king steps forward'));
  }
  return list;
}

/** What is good about the square the piece lands on. */
function squareFacts({ pos, after, move, side, from, to, type }) {
  const list = [];
  const isEndgame = chess.gamePhase(pos) === 'endgame';
  const isMinor = type === chess.KNIGHT || type === chess.BISHOP;
  const listSquares = squares => andList(squares.map(chess.squareName));
  if (type === chess.PAWN && CENTRE.includes(to)) {
    const guarded = listSquares(chess.attacksFrom(after, to).filter(square => !after.board[square]));
    list.push(
      guarded
        ? fact('space', `it keeps their pieces off ${guarded}`, `guards ${guarded}`)
        : fact('space', 'it puts a pawn in the centre', 'a pawn in the centre'),
    );
  } else if (!isEndgame && (isMinor || type === chess.PAWN) && chess.rowFromHome(to, side) > 0) {
    const attacked = targetsOf(pos, move);
    const isYours = square => after.board[square] && chess.sideAt(after, square) === side;
    const covered = listSquares(
      chess
        .attacksFrom(after, to)
        .filter(square => CENTRE.includes(square) && !attacked.includes(square) && !isYours(square)),
    );
    if (covered) list.push(fact('centre', `it covers ${covered} in the centre`, `covers ${covered}`));
  }
  const isDeep = chess.rowFromHome(to, side) >= 4;
  if (isMinor && isDeep && !isEndgame && !pawnCanHit(after, to, side ^ 1) && chess.threatOn(after, to) < 100) {
    list.push(fact('post', 'no enemy pawn can ever chase it away from there', 'safe from pawns'));
  }
  const isPiece = type !== chess.PAWN && type !== chess.KING;
  if (isPiece && !chess.isCapture(move) && !chess.describe(pos, move).has('develop')) {
    const reachBefore = mobility(pos, from);
    const reach = mobility(after, to);
    if (reach >= reachBefore + 3 && reach >= reachBefore * 1.5) {
      list.push(
        fact('active', `it can reach ${reach} squares from there, up from ${reachBefore}`, 'sees more of the board'),
      );
    }
  }
  return list;
}

/** Joins the first two facts: "it attacks their queen, and it gives check". '' if there are none. */
export const factLine = list =>
  list
    .slice(0, 2)
    .map(({ text }) => text)
    .join(', and ');

/**
 * Two pieces of the same kind facing each other, with yours protected: that's an offer to trade, not an attack.
 * `after` is the position after the move, `yours` and `theirs` are the squares of the two pieces.
 */
export function offersTrade(after, yours, theirs) {
  const type = chess.typeAt(after, yours);
  const side = chess.sideAt(after, yours);
  return (
    type === chess.typeAt(after, theirs) &&
    type !== chess.PAWN &&
    chess.attackersOf(after, yours, side).length > 0 &&
    chess.attackersOf(after, yours, side ^ 1).includes(theirs)
  );
}

/** True only if the move attacks nothing at all and opens no line for another piece. */
export function isIdle(pos, move) {
  if (chess.moveFlags(move)) return false;
  const side = pos.turn;
  const to = chess.moveTo(move);
  const after = positionAfter(pos, [pos.uci(move)]);
  const attacksNothing = chess
    .attacksFrom(after, to)
    .every(square => !after.board[square] || chess.sideAt(after, square) === side);
  const opensNothing = piecesOf(pos, side)
    .filter(square => square !== chess.moveFrom(move))
    .filter(square => [chess.BISHOP, chess.ROOK, chess.QUEEN].includes(chess.typeAt(pos, square)))
    .every(square => mobility(after, square) <= mobility(pos, square));
  return !after.inCheck() && attacksNothing && opensNothing && chess.threatOn(after, to) < 100;
}

/** Their pieces that the moved piece newly attacks, and that are worth more than it or that nothing protects. */
export function targetsOf(pos, move) {
  const alreadyAttacked = chess.attacksFrom(pos, chess.moveFrom(move));
  return threatTargets(pos, move).filter(square => !alreadyAttacked.includes(square));
}
