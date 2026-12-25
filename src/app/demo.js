// Acts moves out on the board, or shows an earlier position there. Either way, the real position comes back afterwards.

import { clamp } from '../coach/score.js';
import { $, $$ } from './browser.js';
import { hold, unhold } from './clock.js';
import { playSound } from './sound.js';

const FIRST_STEP_AFTER = 650; // ms
const PUT_BACK_AFTER = 3400;

/**
 * What's being shown, or null.
 * @type {?{panel: CoachPanel, tab: Tab, isStill: boolean, positions: Array<Position>, step: number, isAuto: boolean, hasEnded: boolean,
 *     onEnd: function(), timer: number}}
 */
let shown = null;

/** Whether something is being shown, on this panel's board if you give one. */
export const isShowing = panel => !!shown && (!panel || shown.panel === panel);
export const isActingOut = panel => isShowing(panel) && !shown.isStill;

/**
 * Acts out a tab's story.
 * @param {CoachPanel} panel
 * @param {Tab} tab
 * @param {Object=} options
 * @param {boolean=} options.isAuto It started by itself, so it also puts the board back by itself.
 * @param {function()=} options.onEnd Called once, when the real position is back.
 */
export function startDemo(panel, tab, { isAuto = false, onEnd = () => {} } = {}) {
  replaceDemo();
  const { story } = tab;
  const pos = story.base.clone();
  const positions = [];
  for (const { uci } of story.steps) {
    pos.make(pos.fromUci(uci));
    positions.push(pos.clone());
  }
  const demo = { panel, tab, positions, step: -1, isStill: false, isAuto, hasEnded: false, onEnd };
  shown = demo;
  if (panel.options.hasClock) hold('show');
  panel.board.startDemo(story.base, tab.last);
  updatePanel(panel);
  demo.timer = setTimeout(() => nextStep(demo), FIRST_STEP_AFTER);
}

function nextStep(demo) {
  const { step, positions, tab } = demo;
  if (step + 1 < positions.length) {
    showStep(step + 1);
    demo.timer = setTimeout(() => nextStep(demo), 1250 + tab.story.steps[step + 1].text.length * 22);
  } else if (demo.isAuto) {
    demo.timer = setTimeout(stopDemo, PUT_BACK_AFTER);
  } else {
    demo.hasEnded = true; // you asked to see it, so it stays until you put the board back
    updatePanel(demo.panel);
  }
}

function showStep(i) {
  shown.step = i;
  const step = shown.tab.story.steps[i];
  shown.panel.board.showStep(shown.positions[i], step, i + 1);
  playSound(step.cap ? 'capture' : 'move', 0.4);
  updatePanel(shown.panel);
}

/** Goes straight to one step of a story, and stays there. */
export function jumpToStep(panel, tab, i) {
  if (shown?.tab.story !== tab.story) startDemo(panel, tab);
  clearTimeout(shown.timer);
  shown.isAuto = false;
  shown.hasEnded = true;
  showStep(clamp(i, 0, shown.positions.length - 1));
}

/** Shows the earlier position a tab is about, with its arrows. */
export function showEarlier(panel, tab) {
  replaceDemo();
  shown = { panel, tab, isStill: true, onEnd: () => {} };
  if (panel.options.hasClock) hold('show');
  panel.board.setPosition(tab.base, { last: tab.last });
  panel.board.setLines(tab.lines || []);
  panel.setMarks(tab.marks || []);
  const { record } = panel.message;
  if (record) panel.board.setBadge(record.to, record.cls);
}

/** Puts the real position back, with the arrows of the answer you're reading. */
export function stopDemo() {
  if (!shown) return;
  const { panel } = shown;
  replaceDemo();
  panel.showArrows();
  panel.options.drawBadge();
}

/** The same when something else is about to draw on the board, so only the position comes back. */
export function replaceDemo() {
  if (!shown) return;
  const { panel, isStill, timer, onEnd } = shown;
  shown = null;
  clearTimeout(timer);
  const { pos, last } = panel.options.getPosition();
  panel.board.marks = [];
  if (isStill) {
    panel.board.setPosition(pos, { last });
  } else {
    panel.board.endDemo(pos, last);
  }
  unhold('show');
  updatePanel(panel);
  onEnd();
}

/** Marks the step that's on the board, and says what the button under the story does now. */
function updatePanel(panel) {
  const { element } = panel;
  const isPlaying = isActingOut(panel);
  const hasEnded = isPlaying && shown.hasEnded;
  $$('[data-step]', element).forEach((button, i) => {
    const isNow = isPlaying && i === shown.step;
    button.classList.toggle('on', isNow);
    if (isNow) panel.keepInView(button);
  });
  $('.story', element)?.classList.toggle('live', isPlaying && shown.step >= 0);
  $$('.acts [data-k]', element).forEach(button =>
    button.classList.toggle('live', isPlaying && button.dataset.k === shown.tab.key),
  );
  const button = $('.again', element);
  if (!button) return;
  let label = 'Watch it on the board';
  if (isPlaying) label = hasEnded ? panel.options.backLabel : 'Stop';
  $('span', button).textContent = label;
  button.classList.toggle('live', isPlaying);
  button.classList.toggle('ended', hasEnded);
}
