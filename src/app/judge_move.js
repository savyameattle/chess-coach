// Judging a move you made: how good it was, and whether to stop you before it counts.

import * as chess from '../engine/index.js';
import { blunderWarning } from '../coach/blunders.js';
import { buildRecord } from '../coach/record.js';
import { ANALYSIS_MS } from '../coach/score.js';
import { badStory, goodStory } from '../coach/stories.js';
import { settings, WARN_ME } from './settings.js';
import { game, pos } from './state.js';
import { askEngine } from './worker.js';

/** What buildRecord needs to know about the game besides the two positions. */
export function situationBefore(uci) {
  const from = chess.parseSquare(uci.slice(0, 2));
  const hasMinorsAtHome = chess.MINOR_HOME_SQUARES[pos.turn].some(square => {
    const piece = pos.board[square];
    return piece && chess.sideOf(piece) === pos.turn && [chess.KNIGHT, chess.BISHOP].includes(chess.typeOf(piece));
  });
  const isSamePiece = game.pieceLog.includes(from) && chess.typeAt(pos, from) !== chess.PAWN;
  return {
    moveNo: pos.full,
    was: game.evals[game.moves.length - 1],
    repeat: pos.full <= 12 && hasMinorsAtHome && isSamePiece,
  };
}

/**
 * @param {Object} turn The move, what it was played from and how the game stands after it: see playYourMove.
 * @param {function(): boolean} isCurrent Whether the game is still where it was when the move was made.
 * @return {Promise<?{record: Object, warning: ?Object, after: Object}>} The move's record, the reason to stop it if there is one, and what
 *     the engine makes of the position after it. Null if the game has changed in the meantime.
 */
export async function judgeMove(turn, isCurrent) {
  const { uci, movesBefore, situation, status, isSure } = turn;
  // If you asked about this move before, it's judged by the same look, so the coach doesn't change its mind.
  const [before, after] = await Promise.all([
    game.advised[movesBefore.join()],
    game.looked[game.fen0 + game.moves.join()] ||
      askEngine('search', game.fen0, [...game.moves], { timeMs: ANALYSIS_MS }),
  ]);
  if (!isCurrent()) return null;
  const record = buildRecord(game.fen0, movesBefore, uci, before, after, situation);
  if (settings.help < WARN_ME || isSure) return { record, warning: null, after };
  if (status.over) {
    const throwsAwayWin = status.result === '1/2-1/2' && before.score >= 200;
    return { record, warning: throwsAwayWin ? drawWarning(status) : null, after };
  }
  if (!warningFor(record)) return { record, warning: null, after };
  // That was a quick look, so it's only a suspicion. Think longer about both positions, and stop you only if that agrees.
  const closer = await lookCloser(turn, before);
  if (!isCurrent()) return null;
  return closer ? { record: closer, warning: warningFor(closer), after } : { record, warning: null, after };
}

const warningFor = record => blunderWarning(record, badStory(game, record), goodStory(game, record));

async function lookCloser({ uci, movesBefore, situation }, quickLook) {
  const { fen0 } = game;
  const [before, after] = await Promise.all([
    askEngine('line', fen0, movesBefore, { timeMs: 700 }),
    askEngine('line', fen0, [...movesBefore, uci], { timeMs: 800 }),
  ]);
  if (!before.move || !after.move) return null;
  // The best move stays the one you were shown.
  const isSameBest = !quickLook.root || before.move === quickLook.move;
  const best = isSameBest
    ? { ...before, root: quickLook.root }
    : { ...quickLook, score: Math.min(before.score, quickLook.score) };
  return buildRecord(fen0, movesBefore, uci, best, after, situation);
}

function drawWarning({ reason }) {
  let why = `That would end the game as a draw (${reason}), even though you're winning.`;
  if (reason === 'stalemate') {
    why =
      "They would have no legal move but not be in check. That's called stalemate, and it's a draw, even though you're winning.";
  } else if (reason === 'threefold repetition') {
    why = "The same position would come up for the third time. That's a draw, even though you're winning.";
  }
  return { kind: 'draw', title: 'Hold on. That ends it as a draw.', hint: why, story: null };
}
