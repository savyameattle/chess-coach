// The ways to answer a danger: take it, move away, block it, protect the piece, and so on, with the moves that do each.

import * as chess from '../engine/index.js';
import { lineGain, positionAfter } from './lines.js';
import { between, CLOSE_ENOUGH, hanging, realAttackers, threatTargets, valueAt } from './position.js';
import { motifTargets } from './tricks.js';
import { moveWords, nameAt, orList, pieceOn, uncapitalise } from './words.js';

/**
 * @typedef {Object} WayOut
 * @property {string} key What kind of answer it is. See wayOf.
 * @property {boolean} best The strongest move is one of these.
 * @property {string} title "Block the line"
 * @property {string} sub "with your bishop (to e3)"
 * @property {Array<{from: number, to: number, uci: string}>} moves The best one first.
 */

/** Groups the good moves by how they answer `danger`. Returns up to four WayOuts, the best one first. */
export function waysOut(pos, side, analysis, danger) {
  const root = (analysis.root || []).slice().sort((a, b) => b.score - a.score);
  if (!root.length) return [];

  const groups = {};
  for (const option of root) {
    const isBest = option.move === analysis.move;
    if (option.score < root[0].score - CLOSE_ENOUGH && !isBest) continue;
    const move = pos.fromUci(option.move);
    if (!move) continue;
    const key = wayOf(pos, side, danger, move);
    groups[key] = groups[key] || { key, best: false, moves: [] };
    const entry = { from: chess.moveFrom(move), to: chess.moveTo(move), uci: option.move, score: option.score };
    if (isBest) {
      groups[key].best = true;
      groups[key].moves.unshift(entry);
    } else {
      groups[key].moves.push(entry);
    }
  }

  return Object.values(groups)
    .sort((a, b) => b.best - a.best || b.moves[0].score - a.moves[0].score)
    .filter((group, i, all) => all.length < 4 || group.key !== 'other' || group.best)
    .slice(0, 4)
    .map((group, i, all) => describeWay(pos, danger, group, i === 0, all.length === 1));
}

/** Names what `move` does about the danger. */
function wayOf(pos, side, danger, move) {
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const isKing = chess.typeAt(pos, from) === chess.KING;
  if (to === danger.from) return 'take';
  if (danger.kind === 'check') return isKing ? 'king' : 'block';

  const { motif } = danger;
  if (motif && (motif.type === 'discheck' || motif.type === 'doublecheck')) {
    // The point is the line to your king: block it, or step off it.
    const checker = motif.squares[0];
    if (to === checker) return 'take';
    if (isKing) return 'king';
    if (between(checker, pos.kings[side], to)) return 'block';
  }
  if (danger.kind === 'piece' && from === danger.to) return pos.board[to] ? 'trade' : 'move';

  const after = positionAfter(pos, [pos.uci(move)]);
  const isBetterCovered = realAttackers(after, danger.to, side).length > realAttackers(pos, danger.to, side).length;
  const isStillAimedAt = chess.attackersOf(after, danger.to, side ^ 1).includes(danger.from);
  if (danger.kind === 'piece') {
    if (chess.threatOn(after, danger.to) < 100) {
      if (!isStillAimedAt) return 'block';
      if (isBetterCovered) return 'protect';
    }
    const hitsSomething = !!pos.board[to] || threatTargets(pos, move).length > 0;
    return after.inCheck() || hitsSomething ? 'counter' : 'other';
  }
  // Pawns and knights can't have their line cut, but anything can be kept off a square you stand on.
  const attacker = chess.typeAt(after, danger.from);
  if (after.board[danger.to]) return 'block';
  if (!isStillAimedAt && attacker !== chess.PAWN && attacker !== chess.KNIGHT) return 'block';
  if (isBetterCovered) return 'guard';
  if (motif && motifTargets(motif).includes(from)) return 'dodge';
  if (danger.kind === 'mate' && isKing) return 'king';
  return after.inCheck() ? 'counter' : 'other';
}

const WAY_TITLES = {
  take: 'Take it',
  move: 'Move it away',
  trade: 'Use it to take',
  dodge: 'Move the target',
  protect: 'Protect it',
  king: 'Move your king',
  counter: 'Hit back first',
};

function describeWay(pos, danger, { key, best, moves }, isFirst, isOnly) {
  let title = WAY_TITLES[key];
  if (key === 'guard') title = `Guard ${chess.squareName(danger.to)}`;
  if (key === 'block') title = danger.kind === 'promo' ? 'Stand in front of it' : 'Block the line';
  if (key === 'other') {
    title = isOnly ? 'Play this' : 'One way';
    if (!isFirst) title = 'Another way';
  }
  const isOneMove = key === 'counter' || key === 'other';
  return {
    key,
    best,
    title,
    sub: movesInWords(pos, key, moves),
    moves: uniqueBy(moves, move => (key === 'take' ? move.from : `${move.from}-${move.to}`))
      .slice(0, isOneMove ? 1 : 4)
      .map(({ from, to, uci }) => ({ from, to, uci })),
  };
}

function movesInWords(pos, key, moves) {
  const targets = uniqueBy(moves, move => move.to).map(move => move.to);
  switch (key) {
    case 'take': {
      const takers = uniqueBy(moves, move => move.from).slice(0, 3);
      return `with your ${orList(takers.map(move => pieceOn(pos, move.from)))}`;
    }
    case 'move':
    case 'king':
      return `to ${orList(targets.slice(0, 4).map(chess.squareName))}`;
    case 'trade':
      return `their ${orList(targets.slice(0, 2).map(square => pieceOn(pos, square)))}`;
    case 'dodge':
      return orList(piecesWithTargets(pos, moves, 2).map(piece => `your ${piece}`));
    case 'protect':
    case 'guard':
    case 'block':
      return `with your ${orList(piecesWithTargets(pos, moves, 3))}`;
    default: {
      const [{ from, to }] = moves;
      return (
        `your ${nameAt(pos, from)}` + (pos.board[to] ? ` takes the ${pieceOn(pos, to)}` : ` to ${chess.squareName(to)}`)
      );
    }
  }
}

/** "bishop (to e3)", with the piece's own square added when two of the same kind can do it. */
function piecesWithTargets(pos, moves, max) {
  const pieces = uniqueBy(moves, move => move.from).slice(0, max);
  const names = pieces.map(move => nameAt(pos, move.from));
  return pieces.map(({ from, to }, i) => {
    const hasTwin = names.indexOf(names[i]) !== names.lastIndexOf(names[i]);
    const target = pos.board[to] ? `taking the ${pieceOn(pos, to)}` : `to ${chess.squareName(to)}`;
    return `${hasTwin ? pieceOn(pos, from) : names[i]} (${target})`;
  });
}

function uniqueBy(list, keyOf) {
  const seen = new Set();
  return list.filter(item => !seen.has(keyOf(item)) && seen.add(keyOf(item)));
}

/** If the best move leaves the piece on `square` to be taken, says so and why. Otherwise returns ''. */
export function cantSave(pos, side, analysis, square) {
  const move = pos.fromUci(analysis.move);
  const to = chess.moveTo(move);
  const after = positionAfter(pos, [analysis.move]);
  const value = valueAt(pos, square);
  const isLostAnyway = pos.board[to] && chess.threatOn(after, to) >= 100 && valueAt(pos, to) <= value;
  if (chess.moveFrom(move) === square && isLostAnyway) {
    const what = valueAt(pos, to) < value ? 'something' : 'one of theirs';
    return `You can't keep it, but it can take ${what} before it goes.`;
  }
  if (!after.board[square] || chess.sideAt(after, square) !== side || chess.threatOn(after, square) < 100) return '';
  if (chess.typeAt(after, square) === chess.PAWN) {
    return `It's only a pawn, and ${uncapitalise(moveWords(pos, move))} does more than saving it would.`;
  }
  const line = analysis.pv && analysis.pv.length ? analysis.pv : [analysis.move];
  if (lineGain(pos, line, side, 6) >= 0) {
    return "You don't need to save it first. Even if they take it, you win at least as much back.";
  }
  const other = hanging(pos, side, square);
  return other
    ? `You can't save both your ${pieceOn(pos, square)} and your ${pieceOn(pos, other.sq)}. This gets you the most in return.`
    : "You can't really save it. This gets you the most in return.";
}
