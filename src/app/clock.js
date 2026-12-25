// The chess clocks.
// A clock only runs while you can actually play. `holds` lists every reason it's waiting:
//   start  before your first move            read   you're reading what the coach just said
//   wait   you're reading about a mistake    stop   the coach stopped a blunder, and you're finding another move
//   look   you've gone back to an old move   see    you're reading about an old move
//   show   the coach is acting something out pause  you paused it
//   away   another page, tab or window is in front

import * as chess from '../engine/index.js';
import { clamp } from '../coach/score.js';
import { $ } from './browser.js';
import { game, outdate, pos } from './state.js';

/**
 * @typedef {Object} Clock
 * @property {string} key The time limit, as in '10+5'.
 * @property {number} base What each side starts with, in ms.
 * @property {number} inc What each move adds, in ms.
 * @property {Array<number>} t What White and Black have left, not counting the turn that's running now.
 * @property {?number} running The side whose clock is on.
 * @property {number} since When `t` was last brought up to date.
 * @property {Set<string>} holds
 */

const MINUTE = 60000;
const LOW_TIME = 20000;

export const TIME_LIMITS = [
  ['none', 'No limit'],
  ['5+0', '5 min'],
  ['10+0', '10 min'],
  ['20+0', '20 min'],
  ['30+0', '30 min'],
];

/** '10+5' is 10 minutes each and 5 seconds a move. Returns null for no limit. */
export function parseTimeLimit(key) {
  if (!key || key === 'none') return null;
  const [minutes, seconds] = key.split('+').map(Number);
  return { key, base: minutes * MINUTE, inc: seconds * 1000 };
}

export function timeLimitWords(key) {
  const limit = parseTimeLimit(key);
  if (!limit) return 'No time limit';
  return `${limit.base / MINUTE} min each${limit.inc ? ` + ${limit.inc / 1000} sec a move` : ''}`;
}

export const now = () => performance.now();

export const newClock = ({ key, base, inc, t = [base, base] }, holds) => ({
  key,
  base,
  inc,
  t: [...t],
  running: null,
  since: 0,
  holds: new Set(holds),
});

const clock = () => game && game.clock;
const isRunning = side => clock().running === side && !clock().holds.size;

export function clockLeft(side) {
  if (!clock()) return 0;
  return clock().t[side] - (isRunning(side) ? now() - clock().since : 0);
}

/** Takes the time used so far off the clock that's running. */
export function bankTime() {
  if (!clock() || clock().running === null || clock().holds.size) return;
  const time = now();
  clock().t[clock().running] -= time - clock().since;
  clock().since = time;
}

export function startClock(side) {
  if (!clock() || game.over) return;
  clock().running = side;
  clock().since = now();
}

export function stopClock() {
  if (!clock()) return;
  bankTime();
  clock().running = null;
}

/** `side` has moved: their clock stops and the other one starts. */
export function pressClock(side) {
  if (!clock() || game.over) return;
  stopClock();
  clock().t[side] += clock().inc;
  startClock(side ^ 1);
}

export function hold(reason) {
  if (!clock() || clock().holds.has(reason)) return;
  bankTime();
  clock().holds.add(reason);
  tickClocks();
}

export function unhold(reason) {
  if (!clock() || !clock().holds.delete(reason)) return;
  if (!clock().holds.size) clock().since = now();
  tickClocks();
}

/** Whether the clock is waiting for anything other than your first move. */
export const isOnHold = () => !!clock() && [...clock().holds].some(reason => reason !== 'start');

/** About as long as it takes to read this much, in ms. */
export const readingTime = text => clamp(1200 + text.length * 42, 2000, 9000);

let doneReadingTimer = 0;

/** Time to read what the coach just said doesn't come off your clock. */
export function holdWhileReading(text) {
  if (!clock() || game.over) return;
  clearTimeout(doneReadingTimer);
  hold('read');
  doneReadingTimer = setTimeout(() => unhold('read'), readingTime(text));
}

export function doneReading() {
  clearTimeout(doneReadingTimer);
  unhold('read');
}

/** The clocks wait while the game isn't what's in front of you. */
export function syncAway() {
  if (document.hidden || $('#v-play').hidden || !$('#modal').hidden) {
    hold('away');
  } else {
    unhold('away');
  }
}

/** Changes the time limit in the middle of a game. */
export function setTimeLimit(key) {
  if (!game || game.over) return;
  const limit = parseTimeLimit(key);
  game.clock = limit && newClock(limit, game.moves.length < 2 ? ['start'] : []);
  if (!limit) return;
  startClock(pos.turn);
  syncAway();
  if (game.stopped) hold('stop');
  if (game.viewing !== null) hold('look');
}

export function formatClock(ms) {
  const left = Math.max(0, ms);
  if (left < LOW_TIME) return (left / 1000).toFixed(1);
  const seconds = Math.ceil(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

let timeIsUp = () => {};
/** Sets what happens when a clock reaches zero. It's called with the result of the game. */
export const whenTimeIsUp = callback => (timeIsUp = callback);

/** Brings both clocks on the screen up to date, and ends the game when one of them runs out. */
export function tickClocks() {
  if (!clock() || game.over) return;
  drawClock(chess.WHITE);
  drawClock(chess.WHITE ^ 1);
  const { running } = clock();
  if (running === null || clock().holds.size || clockLeft(running) > 0) return;
  stopClock();
  clock().t[running] = 0;
  outdate();
  timeIsUp(resultOnTime(running));
}

function drawClock(side) {
  const face = document.getElementById(side === game.userColor ? 'clk-me' : 'clk-opp');
  if (!face) return;
  const { running, holds } = clock();
  const left = clockLeft(side);
  const isHeld = running === side && holds.size > 0;
  setText(face, formatClock(left));
  face.classList.toggle('on', isRunning(side));
  face.classList.toggle('held', isHeld);
  face.classList.toggle('low', left < LOW_TIME && left > 0);
  const note = $('#clkNote');
  if (running !== side || !note) return;
  const hasNotStarted = holds.has('start') && !game.moves.length;
  const whyHeld = hasNotStarted ? 'Not started' : 'Paused';
  setText(note, isHeld ? whyHeld : 'Change');
}

/** Only touches the page when the text is different, because it runs ten times a second. */
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** Running out of time loses, unless the other side could never checkmate with what it has left. */
function resultOnTime(loser) {
  const winner = loser ^ 1;
  if (!canCheckmate(pos, winner)) {
    return { result: '1/2-1/2', reason: 'time running out with too few pieces left to win' };
  }
  return { result: winner === chess.WHITE ? '1-0' : '0-1', reason: 'time' };
}

function canCheckmate(position, side) {
  const types = [];
  chess.forEachPiece(position, (square, piece) => {
    if (chess.sideOf(piece) === side) types.push(chess.typeOf(piece));
  });
  const isMinor = type => type === chess.KNIGHT || type === chess.BISHOP;
  return types.some(type => type !== chess.KING && !isMinor(type)) || types.filter(isMinor).length >= 2;
}

/** Starts the clocks ticking. They tick all the time, and do nothing when there's no game. */
export function wireClocks() {
  setInterval(tickClocks, 100);
  document.addEventListener('visibilitychange', syncAway);
}
