// The report on a finished game. The progress page and your habits are built from it.

import * as chess from '../engine/index.js';
import { GRADE_ORDER, isMiss } from './grades.js';

/** Goes up when the report changes, so that games saved with an older one get a new one. */
const REPORT_VERSION = 3;

const CLEARLY_WINNING = 250; // in hundredths of a pawn

export const average = numbers => (numbers.length ? numbers.reduce((sum, x) => sum + x, 0) / numbers.length : null);

/**
 * Your moves in a game, and the mistakes the coach stopped (`caught: true`), which say as much about your habits.
 * @param {Object} game
 * @return {Array<MoveRecord>}
 */
export const allRecords = game => [
  ...Object.values(game.recs || {}),
  ...Object.values(game.caught || {}).map(record => ({ caught: true, ...record })),
];

/** The report on a finished game. It's worked out once and kept with the game. */
export function reportOf(game) {
  if (!game.report || game.report.version !== REPORT_VERSION) {
    // In games saved before misses had a name of their own, they still count as mistakes
    for (const record of [...Object.values(game.recs || {}), ...Object.values(game.caught || {})]) {
      if (isMiss(record)) record.cls = 'miss';
    }
    game.report = makeReport(game);
  }
  return game.report;
}

/** @typedef {ReturnType<typeof makeReport>} Report */

function makeReport(game) {
  const records = Object.values(game.recs).sort((a, b) => a.ply - b.ply);
  const flags = {};
  for (const flag of allRecords(game).flatMap(record => record.flags)) flags[flag] = (flags[flag] || 0) + 1;
  const count = flag => flags[flag] || 0;

  return {
    version: REPORT_VERSION,
    moveCount: records.length,
    stoppedCount: Object.keys(game.caught || {}).length,
    result: resultForYou(game),
    counts: Object.fromEntries(GRADE_ORDER.map(grade => [grade, records.filter(r => r.cls === grade).length])),
    development: developmentIn(game),
    tactics: {
      found: count('foundTactic'),
      missed: count('missedTactic') + count('missedWin') + count('missedMate'),
      hung: count('hung'),
    },
    endgame: { wasWinning: records.some(record => record.sb >= CLEARLY_WINNING) },
  };
}

function resultForYou({ result, userColor }) {
  if (!result || result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (userColor === chess.WHITE) ? 'win' : 'loss';
}

/** Whether you brought out your knights and bishops, and when you castled. */
function developmentIn(game) {
  const pos = new chess.Position(game.fen0);
  const home = chess.MINOR_HOME_SQUARES[game.userColor].filter(sq => isMinorPieceOf(game.userColor, pos, sq));
  const leftHome = new Set(); // the squares they have moved from
  let castledOn = null;
  let yourMoves = 0;
  let atHome = null;
  for (const uci of game.moves) {
    const isYours = pos.turn === game.userColor;
    const move = pos.fromUci(uci);
    if (!move) break;
    if (isYours) {
      yourMoves++;
      const from = chess.moveFrom(move);
      if (home.includes(from)) leftHome.add(from);
      if (chess.isCastling(move)) castledOn = pos.full;
    }
    pos.make(move);
    if (isYours && yourMoves === 10) atHome = home.filter(sq => !leftHome.has(sq));
  }
  return {
    applies: game.fen0 === chess.START && yourMoves >= 8, // too short, or it started later: nothing to say about it
    atHome, // after ten moves, or null if the game was shorter
    castledOn,
  };
}

const isMinorPieceOf = (side, pos, sq) =>
  pos.board[sq] !== 0 && chess.sideAt(pos, sq) === side && [chess.KNIGHT, chess.BISHOP].includes(chess.typeAt(pos, sq));
