// Draws the game you're playing: the strips above and below the board, the score, the list of moves and what the coach says.

import * as chess from '../engine/index.js';
import { SLIPS } from '../coach/grades.js';
import { moveNumber } from '../coach/lines.js';
import { $ } from './browser.js';
import { clockLeft, formatClock, holdWhileReading, tickClocks } from './clock.js';
import { messageNow } from './coach_message.js';
import { canUndo, isYourTurn, opponent, shownPly, shownPosition } from './current_game.js';
import { isShowing, replaceDemo } from './demo.js';
import { barsSVG, dots3, I } from './icons.js';
import { keepInView, movesHTML } from './move_list.js';
import { capturedHTML, playerHTML, stepperHTML } from './player_strip.js';
import { drawScoreBar, hideScoreBar, scoreAfter } from './score_bar.js';
import { calm, HELP, settings, SHOW_ME, WARN_ME } from './settings.js';
import { board, coach, game } from './state.js';

const SAY_THINKING_AFTER = 700; // ms

export function drawGame() {
  drawStrips();
  drawCoach();
  drawMoves();
  drawBadge();
  drawScore();
}

/** The names, the clocks and the buttons around the board. */
export function drawStrips() {
  if (!game) return;
  $('#rOpp').innerHTML = opponentStripHTML();
  $('#rMe').innerHTML = game.viewing === null ? yourStripHTML() : lookBackHTML();
  $('#tHelp').innerHTML = `${barsSVG(settings.help)}<span>Help</span>`;
  $('#tHelp').title = `How much the coach helps. Now: ${HELP[settings.help].name}`;
  $('#tUndo').disabled = !canUndo();
  for (const id of ['#tUndo', '#tDraw', '#tHelp']) $(id).hidden = game.over;
  $('#tQuit').innerHTML = game.over ? `${I.plus}<span>New game</span>` : `${I.flag}<span>Resign</span>`;
  tickClocks();
}

function opponentStripHTML() {
  const { name, strength } = opponent();
  const side = game.userColor ^ 1;
  let subtitle = strength;
  if (game.wait !== null) {
    subtitle = 'waiting';
  } else if (game.isBusy && !game.isChecking) {
    subtitle = `thinking ${dots3}`;
  }
  let clock = '';
  if (game.clock) {
    clock = clockHTML('clk-opp', side);
  } else if (canChangeClock()) {
    clock = `<button class="clk none" data-sheet="time">${I.clock}<span>No time limit</span></button>`;
  }
  const captured = capturedHTML(game, shownPosition().pos, side);
  return playerHTML({ name, side, subtitle, captured, clock, canChange: !game.over });
}

function yourStripHTML() {
  const side = game.userColor;
  let subtitle = side ? 'black' : 'white';
  if (game.over) {
    subtitle = '';
  } else if (game.wait !== null) {
    subtitle = 'reading';
  } else if (isYourTurn()) {
    subtitle = 'your move';
  }
  const captured = capturedHTML(game, shownPosition().pos, side);
  return playerHTML({ name: 'You', side, subtitle, captured, clock: game.clock ? clockHTML('clk-me', side) : '' });
}

const canChangeClock = () => !game.over && !game.practice;

function clockHTML(id, side) {
  const note = id === 'clk-me' ? `<small id="clkNote">${game.over ? '' : 'Change'}</small>` : '';
  const face = `<span class="face" id="${id}">${formatClock(clockLeft(side))}</span>`;
  return `<button class="clk" data-sheet="time" title="Change the time limit" ${canChangeClock() ? '' : 'disabled'}>${note}${face}</button>`;
}

/** What's under the board while you look at an earlier move. */
function lookBackHTML() {
  const ply = game.viewing;
  return stepperHTML({
    label: ply < 0 ? 'Start' : `Move ${moveNumber(game.fen0, ply)}`,
    isFirst: ply < 0,
    isLast: ply >= game.moves.length - 1,
    extra: `<button class="lk" data-act="now">${game.over ? 'Back to the result' : 'Back to the game'}</button>`,
  });
}

export function drawMoves() {
  if (!game) return;
  const list = $('#moveList');
  const ply = shownPly();
  list.innerHTML = movesHTML(game, ply, settings.help >= WARN_ME || game.over);
  keepInView(list);
  $('#mPrev').disabled = ply < 0;
  $('#mNext').disabled = ply >= game.moves.length - 1;
}

/** On a phone, the list of moves covers the coach while it's open. */
export const closeMoveList = () => $('#stage').classList.remove('list');

/** The bar that shows who's winning. */
export function drawScore() {
  const bar = $('#evalbar');
  if (!game) {
    hideScoreBar(bar);
    return;
  }
  const moveCount = shownPly() + 1;
  drawScoreBar(bar, {
    score: scoreAfter(game.evals, moveCount),
    side: game.userColor,
    result: game.over && moveCount === game.moves.length ? game.result : null,
    isWhiteBelow: board.side === chess.WHITE,
  });
}

/** The verdict on your last move, on the corner of its square. */
export function drawBadge() {
  if (!game || isShowing(coach)) return;
  const ply = shownPly();
  const record = game.recs[ply] || (game.viewing === null && game.recs[ply - 1]);
  const piece = record && board.pos.board[record.to];
  const isStillThere = piece && chess.sideOf(piece) === game.userColor;
  if (isStillThere && !game.stopped && deservesBadge(record.cls)) {
    board.setBadge(record.to, record.cls);
  } else {
    board.setBadge(-1);
  }
}

function deservesBadge(grade) {
  if (grade === 'book') return false;
  if (settings.help === WARN_ME) return SLIPS.includes(grade);
  return game.over || settings.help > WARN_ME;
}

let lateTimer = 0;

/** Shows what the coach has to say now. `isLate` means "thinking" has been true for a while, so it's worth saying. */
export function drawCoach({ isLate = false } = {}) {
  if (!game || !coach) return;
  clearTimeout(lateTimer);
  let message;
  try {
    message = messageNow();
  } catch (error) {
    console.error(error); // you can still play without the coach
    message = { tone: 'calm', title: 'Your move', body: '' };
  }
  // Thinking usually takes a blink. Until it takes longer, what's there only fades.
  const last = coach.message;
  const isFading = message.isBrief && !isLate && last?.gameId === game.id && !last.isBrief;
  coach.element.classList.toggle('old', !!isFading);
  if (isFading) {
    coach.stopAutoplay();
    board.setLines([]);
    board.setNote();
    lateTimer = setTimeout(() => drawCoach({ isLate: true }), SAY_THINKING_AFTER);
    return;
  }
  coach.show({ ...message, gameId: game.id });
}

/** The time it takes to read what the coach says now doesn't come off your clock. */
export const holdWhileYouRead = () => holdWhileReading($('#coach .ans').textContent);

/** Stops anything the coach is showing on the board. */
export function stopShowing() {
  coach.stopAutoplay();
  replaceDemo();
}

/** With the most help, the coach acts everything out by itself, once each turn, unless you're already doing something. */
export function autoShow() {
  if (settings.help !== SHOW_ME || calm.matches || !isYourTurn() || !game.advice || !coach.tab) return;
  const isElsewhere = document.hidden || $('#v-play').hidden || !$('#modal').hidden;
  const isUsingBoard = board.selected >= 0 || board.drag || board.drawing.current || board.isDrawMode;
  if (isElsewhere || isUsingBoard || isShowing() || game.explaining !== null || game.stopped) return;
  if (game.shownAt === game.moves.length) return;
  game.shownAt = game.moves.length;
  coach.autoplay();
}

export const playPage = {
  show() {
    closeMoveList();
    if (game) drawGame();
  },
  shown() {
    if (game) autoShow();
  },
  redraw() {
    board.applyTheme();
    if (!game) return;
    const { pos: shown, last } = shownPosition();
    board.setPosition(shown, { last, isInstant: true, isRebuilt: true });
    drawGame();
    coach.redraw();
  },
};
