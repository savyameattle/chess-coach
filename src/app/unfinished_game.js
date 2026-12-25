// Saves the game you're playing after every move, so you can close the page and carry on later.

import * as chess from '../engine/index.js';
import { store } from './browser.js';
import { clockLeft } from './clock.js';
import { isPlaying } from './current_game.js';
import { game } from './state.js';

const KEY = 'current';

export const unfinishedGame = () => store.get(KEY, null);
export const clearUnfinished = () => store.set(KEY, null);

export function saveUnfinished() {
  if (!isPlaying()) return;
  const { fen0, moves, userColor, level, practice, goal, id, date, recs, caught, evals, opp, wait, pieceLog, helped } =
    game;
  const clock = game.clock && {
    key: game.clock.key,
    base: game.clock.base,
    inc: game.clock.inc,
    t: [clockLeft(chess.WHITE), clockLeft(chess.BLACK)],
  };
  const saved = {
    fen0,
    moves,
    userColor,
    level,
    practice,
    goal,
    id,
    date,
    recs,
    caught,
    evals,
    opp,
    wait,
    pieceLog,
    helped,
    clock,
  };
  store.set(KEY, saved);
}
