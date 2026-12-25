// Why a piece is in danger: which move caused it, and how the trade on its square works out.
//
// All of it is read off the last positions of the game, by walking back to the moment the piece stopped being safe.

import * as chess from '../engine/index.js';
import { between, cheapestOf, realAttackers } from './position.js';
import { andList, lineName, nameAt, NUMBER_WORDS, oneOrMany, pieceAndPoints, pieceOn, typeName } from './words.js';

/**
 * @typedef {Object} DangerReason
 * @property {number} square
 * @property {Array<number>} attackers The squares of the pieces that can take it.
 * @property {Array<number>} protectors The squares of the pieces that can take back.
 * @property {string} cause Which move put it in danger, or '' if there is nothing sensible to say.
 * @property {string} math Why it can be taken: "So they can take it for free."
 */

/**
 * @param {Array} history The last positions, from recentPositions. The piece is on `square` in the last one.
 * @param {number} square
 * @return {?DangerReason} Null if there is no piece there.
 */
export function whyDanger(history, square) {
  const { pos } = history[history.length - 1];
  if (!pos.board[square]) return null;
  const side = chess.sideAt(pos, square);
  const protectors = realAttackers(pos, square, side);
  let attackers = realAttackers(pos, square, side ^ 1);
  const isKing = other => chess.typeAt(pos, other) === chess.KING;
  // Their king only matters if nothing else can take it, and yours can't take back while they still cover the square.
  if (!attackers.every(isKing)) attackers = attackers.filter(attacker => !isKing(attacker));
  const backers = attackers.length > 1 ? protectors.filter(protector => !isKing(protector)) : protectors;
  const isLost = chess.threatOn(pos, square) >= 100;
  return {
    square,
    attackers,
    protectors,
    cause: isLost ? findCause(history, square, attackers, backers) : '',
    math: attackers.length ? countTrade(pos, square, attackers, protectors, backers, isLost) : '',
  };
}

function findCause(history, square, attackers, backers) {
  const { pos } = history[history.length - 1];
  const piece = pos.board[square];
  const side = chess.sideOf(piece);
  const wasInDanger = step => step.pos.board[square] === piece && chess.threatOn(step.pos, square) >= 100;
  let i = history.length - 1;
  while (i > 0 && history[i].move && history[i].move.to !== square && wasInDanger(history[i - 1])) i--;
  const { move } = history[i];
  if (i === 0 || !move) return '';

  const change = whatChanged(history[i - 1].pos, history[i].pos, move, square, side);
  // Names the square of a piece only if it still stands there.
  change.name = other =>
    pos.board[other] === change.after.board[other] ? pieceOn(change.after, other) : nameAt(change.after, other);
  const { text, isAboutProtector } = (move.side === side ? causeByYou : causeByThem)(change);
  if (!text) return '';
  if (history.length - 1 - i >= 2) {
    // Old news: what matters is that it's still attacked, not how each piece got where it is.
    const others = attackers.length > 1 ? ' and others have' : ' has';
    return `Their ${pieceOn(pos, cheapestOf(pos, attackers))}${others} been able to take it since move ${move.number}.`;
  }
  return isAboutProtector || backers.length ? text : text + protectorThatLeft(history, square);
}

/** What one move changed around the piece on `square`: who attacks it now, and who stopped protecting it. */
function whatChanged(before, after, move, square, side) {
  const guards = realAttackers(before, square, side);
  const guardsNow = realAttackers(after, square, side);
  const attackersBefore = realAttackers(before, square, side ^ 1);
  const attackers = realAttackers(after, square, side ^ 1);
  const newAttackers = attackers.filter(attacker => !attackersBefore.includes(attacker));
  const lostGuards = guards.filter(guard => !guardsNow.includes(guard));
  return {
    before,
    after,
    move,
    square,
    guards,
    guardsNow,
    attackers,
    newAttackers,
    lostGuards,
    uncovered: newAttackers.find(attacker => between(attacker, square, move.from)),
    cutOff: lostGuards.find(guard => between(guard, square, move.to)),
  };
}

// Both of these return { text, isAboutProtector }. The second is true if the text already says which protector is gone.

function causeByYou({
  before,
  after,
  move,
  square,
  guardsNow,
  attackers,
  newAttackers,
  lostGuards,
  uncovered,
  cutOff,
  name,
}) {
  const mover = typeName(move.type);
  const [from, to] = [move.from, move.to].map(chess.squareName);
  if (move.to === square) {
    const attacker = cheapestOf(after, attackers);
    if (move.took) {
      return { text: `You took their ${typeName(move.took)} there, but their ${name(attacker)} can take back.` };
    }
    const reach = chess.typeAt(after, attacker) === chess.PAWN ? 'attacks' : 'can reach';
    return { text: `You moved it to ${to}, a square their ${name(attacker)} ${reach}.` };
  }
  if (lostGuards.includes(move.from) && !guardsNow.includes(move.to)) {
    return {
      text: `Your ${mover} was protecting it from ${from}. When it moved to ${to}, that protection was gone.`,
      isAboutProtector: true,
    };
  }
  if (uncovered !== undefined) {
    return {
      text: `Moving your ${mover} off ${from} opened ${lineName(uncovered, square)} for their ${name(uncovered)}.`,
    };
  }
  if (cutOff !== undefined) {
    return {
      text: `Your ${mover} on ${to} now stands between it and the ${nameAt(after, cutOff)} that was protecting it.`,
    };
  }
  const [unpinned] = newAttackers;
  if (unpinned !== undefined && chess.attackersOf(before, square, chess.sideAt(after, unpinned)).includes(unpinned)) {
    return { text: `Their ${name(unpinned)} was pinned and couldn't take it. Your last move let it go.` };
  }
  return { text: '' };
}

function causeByThem({ after, move, square, guards, newAttackers, lostGuards, uncovered, cutOff, name }) {
  const mover = typeName(move.type);
  const [from, to] = [move.from, move.to].map(chess.squareName);
  const yours = nameAt(after, square);
  if (newAttackers.includes(move.to)) {
    const became = nameAt(after, move.to);
    let how = move.took ? `took your ${typeName(move.took)} on` : 'moved to';
    if (became !== mover) how = `became a ${became} on`;
    return { text: `Their ${mover} ${how} ${to}, and from there it attacks your ${yours}.` };
  }
  if (uncovered !== undefined) {
    const line = lineName(uncovered, square);
    const behind = nameAt(after, uncovered);
    return {
      text: `Their ${mover} moved from ${from} to ${to}. That opened ${line}, so the ${behind} behind it now attacks your ${yours}.`,
    };
  }
  if (move.took && guards.includes(move.to)) {
    return { text: `They took the ${typeName(move.took)} on ${to} that was protecting it.`, isAboutProtector: true };
  }
  if (cutOff !== undefined) {
    return { text: `Their ${mover} on ${to} now stands between it and your ${name(cutOff)}, which was protecting it.` };
  }
  if (lostGuards.length && after.board[lostGuards[0]]) {
    return {
      text: `Your ${name(lostGuards[0])} was protecting it, but now it's pinned to your king and can't take back.`,
    };
  }
  return { text: '' };
}

/** The piece used to have a protector that you moved away: says so, or returns ''. */
function protectorThatLeft(history, square) {
  const piece = history[history.length - 1].pos.board[square];
  const side = chess.sideOf(piece);
  for (let i = history.length - 1; i > 0; i--) {
    const { move, pos: after } = history[i];
    const before = history[i - 1].pos;
    if (before.board[square] !== piece || after.board[square] !== piece) return '';
    if (!move || move.side !== side || move.to === square || move.from === square) continue;
    const wasGuard = realAttackers(before, square, side).includes(move.from);
    if (wasGuard && !realAttackers(after, square, side).includes(move.to)) {
      const [from, to] = [move.from, move.to].map(chess.squareName);
      return ` Your ${typeName(move.type)} used to protect it from ${from}, but it moved to ${to}.`;
    }
  }
  return '';
}

/** Counts up the trade on the piece's square, in a sentence. */
function countTrade(pos, square, attackers, protectors, backers, isLost) {
  if (!backers.length) {
    const pinned = chess
      .attackersOf(pos, square, chess.sideAt(pos, square))
      .find(protector => chess.pinnedOff(pos, protector, square));
    if (pinned !== undefined) {
      return `Your ${pieceOn(pos, pinned)} looks like it protects it, but it's pinned to your king and can't take back.`;
    }
    return protectors.length
      ? "Your king can't take back, because another of their pieces covers that square."
      : 'So they can take it for free.';
  }
  const type = chess.typeAt(pos, square);
  const taker = Math.min(...attackers.map(attacker => chess.typeAt(pos, attacker)));
  if (taker !== chess.KING && chess.POINTS[taker] < chess.POINTS[type]) {
    return `It's protected, but you'd be trading ${pieceAndPoints(type)} for ${pieceAndPoints(taker)}.`;
  }
  if (!isLost) return '';
  if (attackers.length <= backers.length) {
    return "It's protected, but the trades on that square come out in their favour.";
  }
  if (backers.length < protectors.length) {
    const names = andList(backers.slice(0, 2).map(backer => pieceOn(pos, backer)));
    return `Only your ${names} can take back at first, because your king can't step onto a square they still cover. They come out ahead.`;
  }
  const inWords = count => NUMBER_WORDS[Math.min(count, 6)];
  const pieces = oneOrMany(attackers.length, 'piece', 'pieces');
  return `They have ${inWords(attackers.length)} ${pieces} aimed at it and you have ${inWords(backers.length)} protecting it, so they come out ahead.`;
}

/** The row of attackers and protectors that answers "who?" at a glance. Null if nothing attacks the piece. */
export function evidence(reason) {
  if (!reason || !reason.attackers.length) return null;
  return { attackers: reason.attackers, protectors: reason.protectors };
}

/** Arrows from everything that attacks the piece. */
export const hitLines = reason =>
  reason ? reason.attackers.map(from => ({ from, to: reason.square, who: 'they' })) : [];

/** The reason in a few words, to sit on the piece itself. `danger` is what findDanger returned. */
export function dangerNote(pos, danger, reason) {
  const attacks = reason.attackers.length;
  const protects = reason.protectors.length;
  const taker = chess.typeAt(pos, danger.from);
  let text = '';
  if (!protects) {
    text = 'Nothing protects it';
  } else if (taker !== chess.KING && chess.POINTS[taker] < chess.POINTS[chess.typeAt(pos, danger.to)]) {
    text = `They'd give a ${typeName(taker)} for it`;
  } else if (attacks > protects) {
    text = `${attacks} attack it, ${protects} ${oneOrMany(protects, 'protects', 'protect')} it`;
  }
  return text ? { sq: danger.to, who: 'they', text } : null;
}
