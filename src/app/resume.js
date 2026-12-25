// Picks up the game you were playing when the page was closed.

import * as chess from '../engine/index.js';
import { hold, newClock } from './clock.js';
import { endGame, setUpGame, startTurn } from './play.js';
import { settings, WARN_ME } from './settings.js';
import { game, pos, setGame } from './state.js';
import { clearUnfinished } from './unfinished_game.js';

/** Returns false if that game can't be used, and then forgets it. */
export function resumeGame(saved) {
  try {
    setUpGame({
      ...saved,
      ...playedMoves(saved),
      wait: null, // it's set again below, if there's still something to read
      clock: saved.clock && newClock(saved.clock, ['start']),
    });
    const status = pos.status();
    if (status.over) {
      endGame(status);
      return true;
    }
    if (pos.turn !== game.userColor && game.recs[saved.wait] && settings.help >= WARN_ME) {
      game.wait = saved.wait;
      hold('wait');
    }
    startTurn();
    return true;
  } catch (error) {
    console.error(error);
    setGame(null);
    clearUnfinished();
    return false;
  }
}

/** The saved moves, up to the first one that isn't legal, with their short names. */
function playedMoves({ fen0, moves }) {
  const position = new chess.Position(fen0);
  const sans = [];
  for (const uci of moves) {
    const move = position.fromUci(uci);
    if (!move) break;
    sans.push(position.san(move));
    position.make(move);
  }
  return { moves: moves.slice(0, sans.length), sans };
}
