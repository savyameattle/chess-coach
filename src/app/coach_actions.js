// What the buttons under the coach do during a game, apart from the ones that only change what the coach says.

import { shownPly } from './current_game.js';
import { finishedGame, savedGame } from './history.js';
import { backToGame, explainMove, lookAt } from './look_back.js';
import { carryOn, newGame, playAnyway, undo } from './play.js';
import { drawCoach } from './play_screen.js';
import { game } from './state.js';
import { pages, showView } from './views.js';

const COACH_ACTIONS = {
  now: backToGame,
  go: carryOn,
  anyway: playAnyway,
  undo,
  peek() {
    game.hintAt = game.moves.length;
    drawCoach();
  },
  again: () => showView('start'),
  learn: () => showView('learn'),
  redo: () => newGame(game),
  review: () => pages.game.open(savedGame(game.id) || finishedGame(game)),
};

/** `action` is the button's data-act and `data` all of its data attributes. */
export function onCoachButton(action, data) {
  if (action) {
    COACH_ACTIONS[action]();
  } else if (data.see) {
    explainMove(Number(data.see));
  } else if (data.ply) {
    lookAt(Number(data.ply));
  } else if (data.go2) {
    lookAt(shownPly() + (data.go2 === 'prev' ? -1 : 1));
  }
}
