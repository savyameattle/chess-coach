// Starts a game from any page.

import { leaveGame } from './menus.js';
import { newGame } from './play.js';
import { setGame } from './state.js';
import { showView } from './views.js';

/** Goes to the board and starts a game there, after asking if there's another one going on. See newGame for the options. */
export function startGame(options) {
  leaveGame(() => {
    setGame(null);
    showView('play');
    newGame(options);
  });
}
