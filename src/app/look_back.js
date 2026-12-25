// Looking back during a game: an earlier position on the board, or the coach on an earlier move.

import { clamp } from '../coach/score.js';
import { hold, unhold } from './clock.js';
import { isYourTurn, lastMoveOf, shownPly, shownPosition } from './current_game.js';
import { closeMoveList, drawCoach, drawGame, holdWhileYouRead, stopShowing } from './play_screen.js';
import { board, game, pos } from './state.js';

/** Shows an earlier position. -1 is the starting position. */
export function lookAt(ply) {
  if (!game || !game.moves.length) return;
  const last = game.moves.length - 1;
  const target = clamp(ply, -1, last);
  if (!game.over && target >= last) {
    backToGame();
    return;
  }
  const distance = Math.abs(target - shownPly());
  stopShowing();
  game.viewing = target;
  game.explaining = null;
  board.isInteractive = false;
  hold('look');
  unhold('see');
  const shown = shownPosition();
  board.drawing.erase();
  board.setMarks([]);
  board.setPosition(shown.pos, { last: shown.last, isInstant: distance > 1 });
  closeMoveList();
  drawGame();
}

export function backToGame() {
  if (!game || (game.viewing === null && game.explaining === null)) return;
  stopShowing();
  const wasLookingBack = game.viewing !== null;
  game.viewing = null;
  game.explaining = null;
  board.isInteractive = !game.over;
  if (wasLookingBack) {
    board.drawing.erase();
    board.setPosition(pos, { last: lastMoveOf(pos) });
  }
  unhold('look');
  unhold('see');
  drawGame();
}

/** The coach explains an earlier move while the board stays where it is. */
export function explainMove(ply) {
  stopShowing();
  game.explaining = ply;
  drawCoach();
  if (isYourTurn()) {
    holdWhileYouRead();
  } else {
    hold('see');
  }
}
