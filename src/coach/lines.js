// Following a line of moves: the position it leads to, and what it wins or loses.
//
// A line is a list of moves written like "e2e4".

import * as chess from '../engine/index.js';

/** The position after a game's moves. Stops at the first move that isn't legal. */
export function positionAt(fen, moves) {
  const pos = new chess.Position(fen);
  for (const uci of moves) {
    const move = pos.fromUci(uci);
    if (!move) break;
    pos.make(move);
  }
  return pos;
}

/** The position after `line`, or null if one of its moves isn't legal. `pos` itself stays as it is. */
export function positionAfter(pos, line) {
  const after = pos.clone();
  for (const uci of line) {
    const move = after.fromUci(uci);
    if (!move) return null;
    after.make(move);
  }
  return after;
}

/**
 * The positions after the last `count` moves, and the one before them, each with the move that led to it.
 * @return {Array<{pos: Position, move: ?PastMove}>} `move` is null for the start of the game.
 *
 * @typedef {Object} PastMove
 * @property {number} from
 * @property {number} to
 * @property {number} type The type of the piece that moved.
 * @property {number} side Who played it.
 * @property {number} took The type of the piece it took, or 0.
 * @property {boolean} isCastling
 * @property {number} number "12" for both White's and Black's twelfth move.
 */
export function recentPositions(fen, moves, count) {
  const pos = new chess.Position(fen);
  const recent = [];
  const firstKept = moves.length - count;
  if (firstKept <= 0) recent.push({ pos: pos.clone(), move: null });
  moves.forEach((uci, i) => {
    const move = pos.fromUci(uci);
    if (!move) return;
    const from = chess.moveFrom(move);
    const to = chess.moveTo(move);
    const past = {
      from,
      to,
      type: chess.typeAt(pos, from),
      side: pos.turn,
      took: chess.isCapture(move) ? chess.typeAt(pos, to) || chess.PAWN : 0,
      isCastling: chess.isCastling(move),
      number: pos.full,
    };
    pos.make(move);
    if (i >= firstKept - 1) recent.push({ pos: pos.clone(), move: past });
  });
  return recent;
}

/** The first `max` moves of a line the way chess players write them: "Nf3". */
export function lineToSans(pos, line, max) {
  const after = pos.clone();
  const sans = [];
  for (const uci of line.slice(0, max)) {
    const move = after.fromUci(uci);
    if (!move) break;
    sans.push(after.san(move));
    after.make(move);
  }
  return sans;
}

/** The number of a move, which White's move and Black's answer share. `ply` counts both from 0. */
export function moveNumber(fen0, ply) {
  const start = new chess.Position(fen0);
  return start.full + Math.floor((ply + start.turn) / 2);
}

const lead = (pos, side) => chess.material(pos, side) - chess.material(pos, side ^ 1);

/**
 * Plays the first `max` moves of a line. Returns what `side` gains, in points, and the squares it takes something on.
 * The line can stop in the middle of a trade, so the gain is the lower of the last two moves.
 */
export function lineWalk(pos, line, side, max) {
  const start = lead(pos, side);
  const balance = [];
  const took = [];
  for (const uci of line.slice(0, max)) {
    const move = pos.fromUci(uci);
    if (!move) break;
    if (pos.turn === side && chess.isCapture(move)) took.push(chess.moveTo(move));
    pos.make(move);
    balance.push(lead(pos, side) - start);
  }
  balance.forEach(() => pos.unmake());
  return { gain: balance.length ? Math.min(...balance.slice(-2)) : 0, took };
}

export const lineGain = (pos, line, side, max) => lineWalk(pos, line, side, max).gain;

/**
 * What the first `max` moves of a line really change for `side`, in points. A trade has to be finished before anything
 * counts as lost, so if they stop in the middle of one, this plays out the captures left on that square.
 */
export function lineCost(pos, line, side, max) {
  const target = uci => uci.slice(2, 4);
  let end = Math.min(max, line.length);
  while (end < line.length && target(line[end]) === target(line[end - 1])) end++;
  const after = pos.clone();
  let endsInCapture = false;
  for (const uci of line.slice(0, end)) {
    const move = after.fromUci(uci);
    if (!move) break;
    endsInCapture = chess.isCapture(move);
    after.make(move);
  }
  if (endsInCapture && end === line.length) {
    const rest = takeBacks(after, [], chess.parseSquare(target(line[end - 1])));
    rest.forEach(uci => after.make(after.fromUci(uci)));
  }
  return lead(after, side) - lead(pos, side);
}

/** The captures that would sensibly follow on `square` once `line` has been played: up to four, the cheapest piece first. */
export function takeBacks(pos, line, square) {
  const after = positionAfter(pos, line);
  const captures = [];
  while (after && captures.length < 4) {
    const [best] = capturesOn(after, square)
      .map(move => ({
        move,
        gain: chess.captureGain(after, chess.moveFrom(move), square, false),
        cost: chess.POINTS[chess.typeAt(after, chess.moveFrom(move))] || 99, // the king goes last
      }))
      .sort((a, b) => b.gain - a.gain || a.cost - b.cost);
    if (!best || best.gain < 0) break;
    captures.push(after.uci(best.move));
    after.make(best.move);
  }
  return captures;
}

export const capturesOn = (pos, square) =>
  pos.legal().filter(move => chess.isCapture(move) && chess.moveTo(move) === square);

/** Whether a move takes back on the square where the other side has just taken something. */
export function isRecapture(pos, move) {
  const last = pos.history[pos.history.length - 1];
  return !!last?.taken && chess.moveTo(last.move) === chess.moveTo(move);
}
