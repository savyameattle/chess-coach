// Switching between pages.
// main.js fills in `pages`. The pages use this file to reach each other, so it can't import them itself.

import { $, $$ } from './browser.js';
import { syncAway } from './clock.js';
import { replaceDemo } from './demo.js';
import { coach, setView, view } from './state.js';

/**
 * What a page can do. All of these are optional, and some pages have more of their own.
 * @typedef {Object} Page
 * @property {function()=} show Draws it.
 * @property {function()=} shown It's on the screen now.
 * @property {function()=} leave Another page is opening.
 * @property {function()=} redraw The colours or the pieces changed.
 * @property {function()=} drawScore The bar that shows who's winning was switched on or off.
 */

/** @type {Object<string, Page>} */
export const pages = {};

/** The button at the top that each page belongs to. */
const SECTION = {
  start: 'play',
  play: 'play',
  learn: 'learn',
  lesson: 'learn',
  progress: 'progress',
  game: 'progress',
};

/** The lists you come back to, and from where. You then find them scrolled to the same place. */
const COMING_BACK = { learn: ['lesson'], progress: ['game', 'lesson'] };

const scrolledTo = {}; // how far down each page was

export function showView(name) {
  coach.stopAutoplay();
  replaceDemo();
  if (name !== view) pages[view].leave?.();
  scrolledTo[view] = window.scrollY;
  const top = COMING_BACK[name]?.includes(view) ? scrolledTo[name] || 0 : 0;
  setView(name);
  for (const page of Object.keys(pages)) $(`#v-${page}`).hidden = page !== name;
  for (const button of $$('.nav button')) {
    if (button.dataset.v === SECTION[name]) {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  }
  pages[name].show?.();
  window.scrollTo(0, top);
  syncAway();
  pages[name].shown?.();
}

/**
 * Draws everything again after the board colours or the pieces changed. The game is redrawn even when it isn't on the screen, so it's
 * right when you go back to it.
 */
export function applyLook() {
  replaceDemo();
  pages.play.redraw();
  if (view !== 'play') pages[view].redraw();
}
