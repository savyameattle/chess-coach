// The window that opens over the page for menus and settings.

import { $, $$ } from './browser.js';
import { syncAway } from './clock.js';
import { isShowing, stopDemo } from './demo.js';
import { I } from './icons.js';
import { autoShow } from './play_screen.js';
import { coach, game, view } from './state.js';

let openedFrom = null; // what had the keyboard before, to give it back afterwards

const dialog = () => $('#modal');

/** Opens a window, or changes the one that's open. `body` and `foot` are HTML. */
export function openDialog({ title, body, foot }) {
  if (dialog().hidden) openedFrom = document.activeElement;
  dialog().innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><header><h2>${title}</h2><button class="xbtn" data-x aria-label="Close">${I.x}</button></header><div class="sb">${body}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
  dialog().hidden = false;
  document.body.style.overflow = 'hidden'; // the page behind it doesn't scroll
  $('[aria-pressed="true"], .xbtn', dialog()).focus({ preventScroll: true });
  coach.stopAutoplay();
  if (isShowing(coach)) stopDemo();
  syncAway();
}

export function closeDialog() {
  if (dialog().hidden) return;
  dialog().hidden = true;
  dialog().innerHTML = '';
  document.body.style.overflow = '';
  buttonToReturnTo()?.focus({ preventScroll: true });
  openedFrom = null;
  syncAway();
  if (game && view === 'play') autoShow();
}

/** The button that opened it. It may have been drawn again since then. */
function buttonToReturnTo() {
  if (!openedFrom || openedFrom.isConnected) return openedFrom;
  const { sheet } = openedFrom.dataset;
  return sheet && $(`section:not([hidden]) [data-sheet="${sheet}"]`);
}

/** Keeps the Tab key inside the window. */
export function keepTabInDialog(event) {
  const controls = $$('button:not(:disabled), input', dialog()).filter(control => control.offsetParent);
  const i = controls.indexOf(document.activeElement);
  const isLeaving = event.shiftKey ? i <= 0 : i < 0 || i === controls.length - 1;
  if (!isLeaving) return;
  event.preventDefault();
  controls.at(event.shiftKey ? -1 : 0).focus();
}
