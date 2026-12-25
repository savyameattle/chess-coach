// Looking ahead. This is an alpha-beta search that goes one move deeper each round until its time runs out.
//
// Scores are always for the side to move, so going one move deeper turns the score around ("negamax"). `alpha` is the score that side
// is already sure of, and `beta` the most the other side will allow. Anything outside that window doesn't need an exact answer.
//
// The usual abbreviations: `ply` is how many moves into the search a position is, and `depth` how many are left to look at.

import { captureGain, threatOn } from './captures.js';
import { evaluate, MATE, VALUE } from './evaluate.js';
import {
  forEachPiece,
  isCapture,
  isEnPassant,
  KING,
  moveFrom,
  moveTo,
  PAWN,
  promotionOf,
  sideOf,
  SQUARES,
  typeOf,
} from './rules.js';

const INFINITY = MATE * 2;
const isMateScore = score => Math.abs(score) > MATE - 1000;

// Positions already looked at, so that reaching one by another route costs nothing. The place in the table comes from one half of the
// hash, and the other half is kept to check that it's really the same position. A new position simply replaces the old one.
const TABLE_SIZE = 1 << 19;
const table = {
  check: new Int32Array(TABLE_SIZE),
  move: new Int32Array(TABLE_SIZE),
  score: new Int32Array(TABLE_SIZE),
  depth: new Int8Array(TABLE_SIZE),
  kind: new Int8Array(TABLE_SIZE),
};
const EXACT = 1;
const AT_LEAST = 2;
const AT_MOST = 3;

const placeOf = pos => pos.hashLow & (TABLE_SIZE - 1);
const isKnown = (pos, place) => table.check[place] === pos.hashHigh && table.kind[place] !== 0;

export function forgetPositions() {
  table.check.fill(0);
  table.move.fill(0);
  table.kind.fill(0);
}

function remember(pos, depth, ply, best, bestMove, kind) {
  const place = placeOf(pos);
  table.check[place] = pos.hashHigh;
  table.move[place] = bestMove;
  // A checkmate is scored by how far it is from here, not from where the search started
  table.score[place] = isMateScore(best) ? best + Math.sign(best) * ply : best;
  table.depth[place] = depth;
  table.kind[place] = kind;
}

function rememberedScore(place, ply) {
  const score = table.score[place];
  return isMateScore(score) ? score - Math.sign(score) * ply : score;
}

/** Whether a position seen before settles this one. */
function settles(place, depth, ply, alpha, beta) {
  if (table.depth[place] < depth) return false;
  const kind = table.kind[place];
  const score = rememberedScore(place, ply);
  return kind === EXACT || (kind === AT_LEAST && score >= beta) || (kind === AT_MOST && score <= alpha);
}

const OUT_OF_TIME = { isOutOfTime: true }; // thrown to stop the search wherever it is

const run = {
  nodes: 0, // positions looked at
  deadline: 0,
  rootMove: 0, // the best first move in this round so far
  killers: [], // by ply: the last two quiet moves that turned out too good for the other side to allow
  cutoffs: new Int32Array(16 * 128), // how often each piece going to each square did that
};

function startRun(timeMs) {
  run.nodes = 0;
  run.deadline = now() + timeMs;
  run.killers = [];
  run.cutoffs.fill(0);
}

// The Mac's own JavaScript, which runs the tests, has no performance.now
const now = typeof performance === 'undefined' ? () => preciseTime() * 1000 : () => performance.now();

function countNode() {
  run.nodes++;
  if (run.nodes % 2048 === 0 && now() > run.deadline) throw OUT_OF_TIME;
}

/** Runs a search. If time runs out, the position is put back the way it was and the answer is null. */
function untilTimeIsUp(pos, look) {
  const movesBefore = pos.history.length;
  try {
    return look();
  } catch (error) {
    if (error !== OUT_OF_TIME) throw error;
    while (pos.history.length > movesBefore) pos.unmake();
    return null;
  }
}

const FIRST_KILLER = 900000;
const SECOND_KILLER = 899000;

/** Guesses how good a move is, so that the best ones come first and the rest can be skipped sooner. */
function orderScore(pos, move, knownBest, ply) {
  if (move === knownBest) return 2000000;
  const { board } = pos;
  const mover = board[moveFrom(move)];
  if (isCapture(move)) {
    // The most valuable piece first, taken by the cheapest one
    const taken = isEnPassant(move) ? PAWN : typeOf(board[moveTo(move)]);
    return 1000000 + taken * 100 - typeOf(mover) + (promotionOf(move) ? 5000 : 0);
  }
  if (promotionOf(move)) return 950000 + promotionOf(move);
  const killers = run.killers[ply];
  if (killers && killers[0] === move) return FIRST_KILLER;
  if (killers && killers[1] === move) return SECOND_KILLER;
  return run.cutoffs[mover * 128 + moveTo(move)];
}

/** Moves the most promising move that's left to place `i`. Most searches stop early, so sorting them all would be wasted. */
function bringBestForward(moves, scores, i) {
  let best = i;
  for (let j = i + 1; j < moves.length; j++) if (scores[j] > scores[best]) best = j;
  const move = moves[best];
  const score = scores[best];
  moves[best] = moves[i];
  scores[best] = scores[i];
  moves[i] = move;
  scores[i] = score;
}

/** At the end of a line, plays out the captures before scoring, so it never stops in the middle of a trade. */
function searchCaptures(pos, alpha, beta, ply) {
  countNode();
  const standing = evaluate(pos);
  if (standing >= beta || ply > 60) return standing;
  alpha = Math.max(alpha, standing);
  const moves = pos.pieceMoves(true);
  const scores = moves.map(move => orderScore(pos, move, 0, ply));
  for (let i = 0; i < moves.length; i++) {
    bringBestForward(moves, scores, i);
    if (isHopeless(pos, moves[i], standing, alpha) || !pos.make(moves[i])) continue;
    const score = -searchCaptures(pos, -beta, -alpha, ply + 1);
    pos.unmake();
    if (score >= beta) return score;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}

/** A capture that can't bring the score up to alpha, or that loses material. */
function isHopeless(pos, move, standing, alpha) {
  if (promotionOf(move)) return false;
  const { board } = pos;
  const from = moveFrom(move);
  const to = moveTo(move);
  const gain = isEnPassant(move) ? VALUE[PAWN] : VALUE[typeOf(board[to])];
  if (standing + gain + 200 < alpha) return true;
  return typeOf(board[from]) > typeOf(board[to]) && captureGain(pos, from, to, isEnPassant(move)) < 0;
}

/** The score of a position, looking `depth` moves ahead. */
function searchMoves(pos, depth, alpha, beta, ply, mayPass) {
  const needsExact = beta - alpha > 1;
  if (ply > 0) {
    if (pos.half >= 100 || pos.repCount() >= 2) return 0;
    // A checkmate can't come sooner than on this move
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;
  }
  const inCheck = pos.inCheck();
  if (inCheck) depth++;
  if (depth <= 0) return searchCaptures(pos, alpha, beta, ply);
  countNode();

  const place = placeOf(pos);
  const known = isKnown(pos, place);
  const canSkip = ply > 0 && !needsExact;
  if (known && canSkip && settles(place, depth, ply, alpha, beta)) return rememberedScore(place, ply);
  const knownBest = known ? table.move[place] : 0; // read it now: the search below may overwrite it
  if (canSkip && !inCheck) {
    const enough = isAlreadyEnough(pos, depth, beta, ply, mayPass);
    if (enough !== null) return enough;
  }

  const moves = pos.pieceMoves(false);
  const scores = moves.map(move => orderScore(pos, move, knownBest, ply));
  const alphaBefore = alpha;
  let best = -INFINITY;
  let bestMove = 0;
  let tried = 0;
  for (let i = 0; i < moves.length; i++) {
    bringBestForward(moves, scores, i);
    const move = moves[i];
    if (!pos.make(move)) continue;
    tried++;
    const isQuiet = !isCapture(move) && !promotionOf(move);
    // Late quiet moves are seldom any good, so they get a shorter look first
    const isLate = tried > 3 && depth >= 3 && isQuiet && !inCheck && scores[i] < SECOND_KILLER && !pos.inCheck();
    let reduction = 0;
    if (isLate) reduction = tried > 8 ? 2 : 1;
    const score = searchAfter(pos, depth - 1, reduction, alpha, beta, ply + 1, tried === 1);
    pos.unmake();
    if (score > best) {
      best = score;
      bestMove = move;
      if (ply === 0) run.rootMove = move;
    }
    alpha = Math.max(alpha, best);
    if (best >= beta) {
      if (isQuiet) rememberCutoff(pos, move, depth, ply);
      break;
    }
  }
  if (!tried) return inCheck ? -MATE + ply : 0;
  let kind = best <= alphaBefore ? AT_MOST : EXACT;
  if (best >= beta) kind = AT_LEAST;
  remember(pos, depth, ply, best, bestMove, kind);
  return best;
}

/**
 * The score of the move just played. After the first move, the question is only whether a move beats the best one so far, which
 * takes less work ("principal variation search"). If it does, it's searched again properly.
 */
function searchAfter(pos, depth, reduction, alpha, beta, ply, isFirst) {
  if (!isFirst) {
    let score = -searchMoves(pos, depth - reduction, -alpha - 1, -alpha, ply, true);
    if (score > alpha && reduction) score = -searchMoves(pos, depth, -alpha - 1, -alpha, ply, true);
    if (score <= alpha || score >= beta) return score;
  }
  return -searchMoves(pos, depth, -beta, -alpha, ply, true);
}

/** Whether the side to move is so far ahead that the other side won't allow this position. Returns the score, or null. */
function isAlreadyEnough(pos, depth, beta, ply, mayPass) {
  const standing = evaluate(pos);
  if (depth <= 3 && standing - 120 * depth >= beta && !isMateScore(beta)) return standing;
  if (!mayPass || depth < 3 || standing < beta || !hasPieces(pos, pos.turn)) return null;
  // If it's still too good after passing, a real move will be too. Only with pieces left: with pawns alone, having to move can be bad.
  pos.makeNull();
  const score = -searchMoves(pos, depth - 3, -beta, -beta + 1, ply + 1, false);
  pos.unmake();
  if (score < beta) return null;
  return isMateScore(score) ? beta : score;
}

/** Whether a side has anything besides pawns and its king. */
function hasPieces(pos, side) {
  for (let i = 0; i < 64; i++) {
    const piece = pos.board[SQUARES[i]];
    if (piece && sideOf(piece) === side && typeOf(piece) !== PAWN && typeOf(piece) !== KING) return true;
  }
  return false;
}

function rememberCutoff(pos, move, depth, ply) {
  const killers = (run.killers[ply] ??= [0, 0]);
  if (killers[0] !== move) {
    killers[1] = killers[0];
    killers[0] = move;
  }
  const index = pos.board[moveFrom(move)] * 128 + moveTo(move);
  run.cutoffs[index] = Math.min(800000, run.cutoffs[index] + depth * depth);
}

const LINE_LENGTH = 12;

/** The line that starts with `first`, as far as the table remembers it. */
export function readLine(pos, first) {
  const line = [];
  const seen = new Set();
  let move = first;
  while (move && line.length < LINE_LENGTH && pos.legal().includes(move)) {
    line.push(move);
    pos.make(move);
    if (seen.has(pos.hashLow)) break; // it goes round in circles
    seen.add(pos.hashLow);
    const place = placeOf(pos);
    move = isKnown(pos, place) ? table.move[place] : 0;
  }
  for (let i = 0; i < line.length; i++) pos.unmake();
  return line;
}

/**
 * @typedef {Object} SearchResult
 * @property {number} move The best move, or 0 if there's none.
 * @property {number} score For the side to move, in hundredths of a pawn.
 * @property {number} depth How many moves ahead it looked.
 * @property {Array<number>} pv The best line, which starts with `move`.
 * @property {number} nodes How many positions it looked at.
 */

/**
 * Looks for the best move, one move deeper each round.
 * @param {Position} pos
 * @param {{timeMs: number, depth: number}} limits Both can be left out.
 * @return {SearchResult}
 */
export function search(pos, { timeMs = 1000, depth: maxDepth = 64 } = {}) {
  startRun(timeMs);
  const [firstMove] = pos.legal();
  if (!firstMove) return { move: 0, score: pos.inCheck() ? -MATE : 0, depth: 0, pv: [], nodes: 0 };
  const found = { move: firstMove, score: 0, depth: 0, pv: [firstMove] };
  for (let depth = 1; depth <= maxDepth; depth++) {
    run.rootMove = 0;
    const score = untilTimeIsUp(pos, () => searchRoot(pos, depth, found.score));
    if (score === null) break;
    found.score = score;
    found.move = run.rootMove || found.move;
    found.depth = depth;
    found.pv = readLine(pos, found.move);
    if (depth > 2 && isMateScore(score) && MATE - Math.abs(score) < depth) break; // nothing can be quicker
    if (now() > run.deadline - timeMs * 0.45) break; // the next round wouldn't finish in time
  }
  return { ...found, nodes: run.nodes };
}

/** One round. The score seldom changes much between rounds, so it first looks close to the last one, which is quicker. */
function searchRoot(pos, depth, lastScore) {
  if (depth >= 4) {
    const score = searchMoves(pos, depth, lastScore - 40, lastScore + 40, 0, false);
    if (Math.abs(score - lastScore) < 40) return score;
  }
  return searchMoves(pos, depth, -INFINITY, INFINITY, 0, false);
}

/**
 * The score of every move, best first. The weaker opponents choose from these. When time runs out, the moves that are left are
 * scored without looking ahead.
 * @return {Array<{move: number, score: number}>}
 */
export function scoreRoot(pos, depth, timeMs) {
  startRun(timeMs);
  return pos
    .legal()
    .map(move => {
      pos.make(move);
      const score =
        untilTimeIsUp(pos, () => searchMoves(pos, depth - 1, -INFINITY, INFINITY, 1, true)) ?? evaluate(pos);
      pos.unmake();
      return { move, score: -score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * The moves that are as good as the best one, best first. Each is searched as deeply as the best move was, so the scores can be
 * compared. If one turns out better, it becomes the best move of `found`. Moves more than `margin` behind, or not checked in time,
 * are left out.
 * @param {Position} pos
 * @param {SearchResult} found
 * @return {Array<{move: number, score: number}>}
 */
export function closeMoves(pos, found, margin, timeMs) {
  const list = [{ move: found.move, score: found.score }];
  if (!found.move || found.depth < 2 || isMateScore(found.score)) return list;
  const order = scoreRoot(pos, 2, 150);
  if (looseAfter(pos, found.move) >= 60) tidyMovesFirst(pos, order);
  run.deadline = now() + timeMs;
  let top = found.score;
  const scoreUpTo = most => -searchMoves(pos, found.depth - 1, -most, margin - top, 1, true);
  untilTimeIsUp(pos, () => {
    for (const { move } of order) {
      if (move === list[0].move) continue;
      pos.make(move);
      let score = scoreUpTo(top + margin);
      if (score >= top + margin) score = scoreUpTo(INFINITY);
      pos.unmake();
      if (score > top) {
        top = score;
        found.move = move;
        found.score = score;
      }
      list.push({ move, score });
    }
  });
  if (found.move !== list[0].move) found.pv = readLine(pos, found.move);
  return list.filter(({ score }) => score > top - margin).sort((a, b) => b.score - a.score);
}

/** When the best move leaves something hanging, the moves that don't come first, in case time runs out. */
function tidyMovesFirst(pos, order) {
  const nearBest = order[0].score - 120;
  for (const one of order) one.isTidy = one.score > nearBest && looseAfter(pos, one.move) < 60;
  order.sort((a, b) => b.isTidy - a.isTidy || b.score - a.score);
}

const takenValue = (pos, move) => VALUE[typeOf(pos.board[moveTo(move)])];

/** How much of yours, pawns aside, could be taken at a loss once this move is played. */
export function looseAfter(pos, move) {
  const side = pos.turn;
  const won = takenValue(pos, move);
  let loose = 0;
  pos.make(move);
  if (!pos.inCheck()) {
    forEachPiece(pos, (sq, piece) => {
      if (sideOf(piece) === side && typeOf(piece) !== PAWN) loose += threatOn(pos, sq);
    });
  }
  pos.unmake();
  return Math.max(0, loose - won);
}

/**
 * A good move can look like a blunder, because something can be taken afterwards. If so, this looks at what happens when they do.
 * @return {?{take: string, pv: Array<string>, score: number}} Their capture, what follows, and the score of that for you.
 */
export function looksRisky(pos, move, timeMs) {
  const won = takenValue(pos, move);
  pos.make(move);
  const capture = temptingCapture(pos, moveTo(move), won);
  let risk = null;
  if (capture) {
    const take = pos.uci(capture);
    pos.make(capture);
    const { pv, score } = search(pos, { timeMs });
    risk = { take, pv: pv.map(next => pos.uci(next)), score };
    pos.unmake();
  }
  pos.unmake();
  return risk;
}

/** Their capture that seems to win the most, after a move to `movedTo` that won `won`. 0 if nothing is worth a warning. */
function temptingCapture(pos, movedTo, won) {
  let tempting = 0;
  let most = 0;
  for (const move of pos.legal()) {
    if (!isCapture(move) || isEnPassant(move)) continue;
    const gain = captureGain(pos, moveFrom(move), moveTo(move), false) - won;
    // The piece that just moved, or a whole piece somewhere else. A loose pawn isn't worth a warning.
    if (gain > most && gain >= (moveTo(move) === movedTo ? 60 : 150)) {
      most = gain;
      tempting = move;
    }
  }
  return tempting;
}
