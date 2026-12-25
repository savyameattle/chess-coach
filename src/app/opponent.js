// How the opponent picks a move, and how long they take over it.
// Weaker ones pick from a list of moves with some chance of a worse one, stronger ones search for the best.

import * as chess from '../engine/index.js';
import { $, pick, sleep } from './browser.js';
import { clockLeft, isOnHold, now } from './clock.js';
import { lastMoveOf } from './current_game.js';
import { isShowing } from './demo.js';
import { settings } from './settings.js';
import { coach, game, gameVersion, pos } from './state.js';
import { thinkingTime } from './thinking_time.js';
import { askEngine } from './worker.js';

const SHORTEST_ANSWER = 320; // ms. Your own piece should land before theirs moves
const PAUSE_AFTER_READING = 450; // ms
const HURRIED_DEPTH = 3; // how far someone looks who moves without thinking it through

/**
 * @param {Level} level The opponent, already made worse by a hurry: see inHurry.
 * @param {number} mostTime How long the engine may take, in ms.
 * @return {Promise<{uci: string, how: string, isKnown: boolean, lead: ?number}>} `how` is 'rand' if they didn't think. `isKnown` means it's
 *     a well-known opening move. `lead` is how far the best move was ahead of the next one, if that's known.
 */
export async function chooseMove(level, mostTime) {
  const version = gameVersion;
  const { fen0, moves } = game;
  const known = fen0 === chess.START ? chess.bookMoves(moves) : [];
  const knowsUntil = level.id <= 2 ? 4 : 14;
  if (known.length && moves.length < knowsUntil && Math.random() < 0.92) {
    return { uci: pick(known), how: 'pick', isKnown: true, lead: null };
  }
  const choice = { uci: null, how: 'pick', isKnown: false, lead: null };
  if (level.mode === 'pick' || Math.random() < (level.snap || 0)) {
    const depth = level.mode === 'pick' ? level.depth : HURRIED_DEPTH;
    const timeMs = Math.min(2500, mostTime * 1.5);
    const scored = await askEngine('root', fen0, [...moves], { depth, timeMs });
    if (version !== gameVersion) return choice;
    if (scored.length) Object.assign(choice, pickCarelessly(scored, level));
    if (scored.length > 1) choice.lead = scored[0].score - scored[1].score;
  } else {
    const timeMs = Math.min(level.time || 1000, mostTime);
    const found = await askEngine('search', fen0, [...moves], { depth: level.depth, timeMs });
    if (version !== gameVersion) return choice;
    choice.uci = found.move;
  }
  choice.uci ||= pos.uci(pos.legal()[0]); // only if the engine failed
  return choice;
}

/** Picks one of these scored moves, best first. The better a move is, the likelier it gets picked. */
function pickCarelessly(scored, level) {
  const isOpening = level.id > 1 && game.moves.length < 24 && !pos.inCheck();
  const sensible = isOpening
    ? scored.filter(({ move, score }) => !isKingWalk(move) || score > scored[0].score - 15)
    : [];
  const choices = sensible.length ? sensible : scored;
  if (Math.random() < level.careless) {
    const half = Math.max(2, Math.ceil(choices.length / 2));
    return { uci: pick(level.id === 1 ? choices : choices.slice(0, half)).move, how: 'rand' };
  }
  const best = choices[0].score;
  const weights = choices.map(({ score }) => Math.exp(Math.max(-30, (Math.max(-3000, score) - best) / level.spread)));
  let left = weights.reduce((sum, weight) => sum + weight, 0) * Math.random();
  const picked = weights.findIndex(weight => {
    left -= weight;
    return left <= 0;
  });
  return { uci: choices[Math.max(0, picked)].move, how: 'pick' };
}

/** Nobody past the first week walks their king out in the opening. Castling is something else. */
function isKingWalk(uci) {
  const move = pos.fromUci(uci);
  const from = chess.moveFrom(move);
  return chess.typeAt(pos, from) === chess.KING && Math.abs(from - chess.moveTo(move)) !== 2;
}

/** How long the opponent should seem to think about the move they chose, in ms. */
export function timeToThink(level, { uci, isKnown, lead }) {
  const left = game.clock ? clockLeft(pos.turn) : null;
  if (!settings.slow) return left !== null && left < 15000 ? 60 : 0;
  const last = lastMoveOf(pos);
  return thinkingTime({
    level,
    left,
    inc: game.clock ? game.clock.inc : 0,
    movesPlayed: Math.floor(game.moves.length / 2),
    choices: pos.legal().length,
    isKnown,
    isTakingBack: !!last && last[1] === chess.parseSquare(uci.slice(2, 4)),
    isInCheck: pos.inCheck(),
    lead,
  });
}

/** Waits for `time` ms from `startedAt`. Time you spend reading or looking at something doesn't count, and they never move during it. */
export async function waitWhileThinking(time, startedAt, isCurrent) {
  const elapsed = now() - startedAt;
  if (elapsed < SHORTEST_ANSWER) await sleep(SHORTEST_ANSWER - elapsed);
  let used = now() - startedAt;
  let wasPaused = false;
  while (isCurrent() && used < time) {
    const from = now();
    await sleep(Math.min(100, time - used));
    if (!isCurrent()) return;
    const isPaused = areYouReading() || isOnHold();
    if (!isPaused && !wasPaused) used += now() - from;
    wasPaused = isPaused;
  }
  while (isCurrent() && areYouReading()) {
    while (isCurrent() && areYouReading()) await sleep(120);
    await sleep(PAUSE_AFTER_READING);
  }
}

const areYouReading = () =>
  game.wait !== null ||
  game.viewing !== null ||
  game.explaining !== null ||
  isShowing(coach) ||
  $('#v-play').hidden ||
  !$('#modal').hidden;
