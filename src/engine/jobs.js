// The slow work the app sends to the engine: finding a move, and everything the coach needs to know about a position.
// Jobs go to a background worker, so what goes in and comes out is plain data, with moves as text like "e2e4".

import { bookMoves } from './book.js';
import { MATE, VALUE } from './evaluate.js';
import { isCapture, moveFrom, moveTo, Position, START, typeAt } from './rules.js';
import { closeMoves, forgetPositions, looksRisky, looseAfter, readLine, scoreRoot, search } from './search.js';

const isDecided = score => Math.abs(score) >= MATE / 5; // checkmate is in sight, so other numbers mean nothing

const JOBS = { ping: () => 'pong', clear: forget, search: findMove, line: findLine, root: scoreAll, advise };

/**
 * Does one piece of work.
 * @param {Object} request
 * @param {string} request.kind A key of JOBS.
 * @param {string} request.fen The position the game started from.
 * @param {Array<string>} request.moves The moves since.
 * @param {Object} request.opts How long it may take, and so on. Each job says what it uses.
 */
export function job(request) {
  const { kind, fen, moves = [], opts = {} } = request;
  const pos = new Position(fen);
  for (const uci of moves) {
    const move = pos.fromUci(uci);
    if (!move) break;
    pos.make(move);
  }
  return JOBS[kind](pos, opts, request);
}

function forget() {
  forgetPositions();
  return true;
}

const toText = (pos, { move, score, depth, pv, nodes }) => ({
  move: move ? pos.uci(move) : null,
  score,
  depth,
  pv: pv.map(next => pos.uci(next)),
  nodes,
});

/** The best move. `timeMs` and `depth` limit how long and how far it looks. */
function findMove(pos, opts) {
  return toText(pos, search(pos, opts));
}

/** The score of every move, best first, looking only `depth` moves ahead. */
function scoreAll(pos, { depth = 1, timeMs = 2000 }) {
  return scoreRoot(pos, depth, timeMs).map(({ move, score }) => ({ move: pos.uci(move), score }));
}

/** The best move and a longer line: it searches, plays the line, and searches again from where that ends. */
function findLine(pos, { timeMs = 900 }) {
  const found = search(pos, { timeMs });
  const line = [...found.pv];
  for (const move of found.pv) pos.make(move);
  for (let again = 0; again < 3 && line.length < 7; again++) {
    const { move, pv } = search(pos, { timeMs: 160 });
    if (!move) break;
    for (const next of pv.slice(0, 10 - line.length)) {
      line.push(next);
      pos.make(next);
    }
  }
  for (let i = 0; i < line.length; i++) pos.unmake();
  return toText(pos, { ...found, pv: line });
}

/**
 * Everything the coach needs before you move. The times are for each part, in ms.
 * @return {Object} The best move, as from a search, and:
 *     root: the moves that are just as good, with their scores, best first
 *     risk: what happens if they take something after the best move, or null: see looksRisky
 *     threat: what they would do if you passed, or null when you're in check
 */
function advise(pos, { timeMs, closeMs = 500, riskMs = 350, threatMs = 300 }, { fen, moves }) {
  const found = search(pos, { timeMs: timeMs || 900 });
  // The first look after the app opens, or on a slow phone, can be too shallow to give advice on. Searching again carries on from there.
  if (found.depth < 11 && !timeMs && found.nodes < 300000 && !isDecided(found.score)) {
    Object.assign(found, search(pos, { timeMs: 1200 }));
  }
  const close = closeMoves(pos, found, 45, closeMs);
  const better = found.move && easierToFollow(pos, found, close, fen === START ? bookMoves(moves) : []);
  if (better && better.move !== found.move) {
    Object.assign(found, better, { pv: readLine(pos, better.move) });
  }
  return {
    ...toText(pos, found),
    root: close.map(({ move, score }) => ({ move: pos.uci(move), score })),
    risk: found.move ? looksRisky(pos, found.move, riskMs) : null,
    threat: pos.inCheck() ? null : findThreat(pos, threatMs),
  };
}

/** Of the moves that are about as good as the best one, the one to suggest. */
function easierToFollow(pos, found, close, book) {
  // In the opening, a well-known move: people have studied those far deeper than the engine can look. The most common come first.
  const known = book
    .map(uci => close.find(({ move }) => pos.uci(move) === uci))
    .find(one => one && one.score >= close[0].score - 30);
  if (known) return known;
  if (isDecided(found.score)) return found;

  // Otherwise the one that leaves nothing hanging, if that makes a difference. It's easier to understand and to follow up. Once you're
  // far ahead a few points either way mean nothing, and an even trade is the simplest way to stay there.
  const slack = Math.max(25, Math.min(45, Math.abs(found.score) / 15));
  const tradeBonus = found.score > 300 ? 60 : 0;
  const loose = move => looseAfter(pos, move) - (isCapture(move) ? tradeBonus : 0);
  const [tidiest] = close
    .filter(({ score }) => score >= found.score - slack)
    .map(one => ({ one, loose: loose(one.move) }))
    .sort((a, b) => a.loose - b.loose);
  return tidiest.loose <= loose(found.move) - 60 ? tidiest.one : found;
}

/** What the other side would do if you passed. */
function findThreat(pos, timeMs) {
  pos.makeNull();
  const { move, score, pv } = search(pos, { timeMs });
  const threat = toText(pos, { move, score, pv });
  // "But I'd just take back": if that's possible and isn't in the line already, see what it leads to
  const isAnswered = pv[1] && moveTo(pv[1]) === moveTo(move);
  const line = isCapture(move) && !isAnswered ? takeBackLine(pos, move) : null;
  pos.unmake();
  return { move: threat.move, score, pv: threat.pv, ...(line && { back: line }) };
}

/** Their capture, your cheapest piece taking back, and what follows. Null if nothing can take back. */
function takeBackLine(pos, capture) {
  pos.make(capture);
  const valueOf = move => VALUE[typeAt(pos, moveFrom(move))];
  const [takeBack] = pos
    .legal()
    .filter(move => moveTo(move) === moveTo(capture))
    .sort((a, b) => valueOf(a) - valueOf(b));
  let line = null;
  if (takeBack) {
    const start = [pos.uci(capture), pos.uci(takeBack)];
    pos.make(takeBack);
    line = [...start, ...search(pos, { timeMs: 200 }).pv.map(move => pos.uci(move))];
    pos.unmake();
  }
  pos.unmake();
  return line;
}
