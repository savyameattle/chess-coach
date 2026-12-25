// Two buttons change what the board does for a moment: "Arrows" draws on it, and "Try a move" asks about a move without playing it.

import { $ } from './browser.js';
import { questionContext } from './coach_answers.js';
import { stopDemo } from './demo.js';
import { board, coach, game, pos } from './state.js';
import { hideToast, toast } from './toast.js';

/** While this is on, touching the board draws. The right mouse button always draws. */
export function setDrawMode(isOn) {
  if (isOn && game?.isTrying) setTryMode(false);
  board.setDrawMode(isOn);
  const button = $('#tDraw');
  button.setAttribute('aria-pressed', isOn);
  $('span', button).textContent = isOn ? 'Done' : 'Arrows';
  if (!isOn) {
    hideToast();
    return;
  }
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const how = isTouch
    ? 'Drag between two squares to draw an arrow, or tap one to circle it.'
    : 'Drag between two squares to draw an arrow, or click one to circle it. The right mouse button does this any time.';
  toast(`${how} Press Done to go back to moving pieces.`);
}

/** While this is on, the next move on the board is a question. It can be a move for either side. */
export function setTryMode(isOn) {
  const canTry = isOn && !!questionContext();
  if (canTry === game.isTrying) return;
  game.isTrying = canTry;
  stopDemo();
  coach.stopAutoplay();
  if (canTry && board.isDrawMode) setDrawMode(false);
  board.select(-1);
  board.element.classList.toggle('trying', canTry);
  coach.redraw();
}

/** The position as if it were their turn, to try out a move of theirs. null when you're in check, because then you can't pass. */
export function positionIfYouPassed() {
  if (pos.inCheck()) return null;
  const passed = pos.clone();
  passed.makeNull();
  return passed;
}
