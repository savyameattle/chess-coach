// The start page. It looks like the page you play on, with the choices for a new game where the coach will be.

import * as chess from '../engine/index.js';
import { LEVELS } from '../coach/levels.js';
import { escapeHtml } from '../coach/words.js';
import { Board } from './board.js';
import { $ } from './browser.js';
import { clockLeft, formatClock, parseTimeLimit, timeLimitWords } from './clock.js';
import { isPlaying, lastMoveOf, opponent } from './current_game.js';
import { currentGoal, goalWithId } from './goal.js';
import { I } from './icons.js';
import { openMenu } from './menus.js';
import { capturedHTML, playerHTML } from './player_strip.js';
import { drawScoreBar, scoreAfter } from './score_bar.js';
import { HELP, settings } from './settings.js';
import { colorsHTML, pressControl } from './setup_controls.js';
import { startGame } from './start_game.js';
import { game, pos } from './state.js';
import { showView } from './views.js';

let startBoard = null;
let isChoosingNew = false; // you're in a game but asked for a new one

function drawStartPage() {
  $('#v-start').innerHTML =
    '<div class="stage"><div class="abv" id="stOpp"></div><div class="s-board"><div id="stBoard"></div><button class="evalbar" id="stBar" tabindex="-1" aria-hidden="true" hidden><i></i><b></b></button></div><div class="blw" id="stMe"></div><section class="coach" id="stSay"></section></div>';
  startBoard = new Board($('#stBoard'));
  drawChoices();
}

function drawChoices() {
  if (isPlaying() && !isChoosingNew) {
    drawUnfinishedGame();
  } else {
    drawNewGame();
  }
}

/** The board and the strips above and below it, for a game you're in or the one you're about to start. */
function drawStage({ position, last, side, score, opponentStrip, yourStrip }) {
  $('#stOpp').innerHTML = playerHTML({ side: side ^ 1, ...opponentStrip });
  $('#stMe').innerHTML = playerHTML({ side, name: 'You', ...yourStrip });
  startBoard.setSide(side);
  // The bar is already there, so the board doesn't move when you press Start.
  drawScoreBar($('#stBar'), { score, side, isWhiteBelow: side === chess.WHITE });
  startBoard.setPosition(position, { last, isInstant: true });
}

const plainClockHTML = ms => `<span class="face">${formatClock(ms)}</span>`;

function drawUnfinishedGame() {
  const { userColor: side, clock, evals, moves, practice } = game;
  const { name, strength } = opponent();
  const stripFor = colour => ({
    captured: capturedHTML(game, pos, colour),
    clock: clock ? plainClockHTML(clockLeft(colour)) : '',
  });
  drawStage({
    position: pos,
    last: lastMoveOf(pos),
    side,
    score: scoreAfter(evals, moves.length),
    opponentStrip: { name, subtitle: strength, ...stripFor(side ^ 1) },
    yourStrip: { subtitle: pos.turn === side ? 'your move' : '', ...stripFor(side) },
  });
  const title = practice ? escapeHtml(practice.title) : `Your game with ${name}`;
  const stopped = clock ? ' Your clock is stopped until you go back.' : '';
  $('#stSay').innerHTML =
    `<div class="ttl"><h1>${title}</h1></div><div class="pan"><div class="ans"><p>You're on move ${pos.full}.${stopped}</p></div><div class="acts"><button class="btn pri" data-back>Carry on</button><button class="btn" data-new>Start a new game</button></div></div>`;
}

function drawNewGame() {
  const { name, strength } = LEVELS[settings.level - 1];
  const limit = parseTimeLimit(settings.tc);
  const strip = { captured: '<span class="took"></span>', clock: limit ? plainClockHTML(limit.base) : '' };
  const color = { r: 'random colour', w: 'white', b: 'black' }[settings.color];
  drawStage({
    position: new chess.Position(chess.START),
    last: null,
    side: settings.color === 'b' ? chess.BLACK : chess.WHITE,
    score: 0,
    opponentStrip: { name, subtitle: strength, ...strip },
    yourStrip: { subtitle: color, ...strip },
  });
  const time = limit ? timeLimitWords(settings.tc).replace(' each', '').replace(' a move', '') : 'No limit';
  const help = HELP[settings.help];
  const goal = currentGoal();
  const goalRow = goal
    ? `<div class="hd"><div class="rows"><p class="rw">${I.goal}<span><b>Your goal this game:</b> ${goalWithId(goal).goal}. It's what has cost you most lately.</span></p></div></div>`
    : '';
  const options = [
    optionHTML('bot', 'Opponent', name, strength),
    optionHTML('time', 'Time each', time),
    optionHTML('help', 'Coach', help.name, help.summary),
    `<div class="opt"><span>You play</span>${colorsHTML(settings.color)}</div>`,
  ];
  $('#stSay').innerHTML =
    `<div class="ttl"><h1>New game</h1></div><div class="pan"><div class="opts">${options.join('')}</div><button class="btn pri big" id="goBtn">Start</button></div>${goalRow}`;
}

/** One choice, which opens the menu to change it. */
function optionHTML(menu, label, value, note) {
  const small = note ? `<small>${note}</small>` : '';
  return `<button class="opt" data-sheet="${menu}"><span>${label}</span><b>${value}${small}</b><em>Change</em></button>`;
}

function onStartPress(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const { sheet: menu, c: color } = button.dataset;
  if (menu) {
    openMenu(menu);
  } else if (button.id === 'goBtn') {
    startGame();
  } else if (button.matches('[data-new]')) {
    isChoosingNew = true;
    drawChoices();
  } else if (button.matches('[data-back]')) {
    showView('play');
  } else if (pressControl(button.dataset, { isInGame: false })) {
    drawChoices();
    $(`#v-start [data-c="${color}"]`).focus({ preventScroll: true });
  }
}

export function wireStartPage() {
  $('#v-start').addEventListener('click', onStartPress);
}

export const startPage = {
  show: drawStartPage,
  redraw: drawStartPage,
  drawScore: drawChoices,
  update: drawChoices,
  leave: () => (isChoosingNew = false),
  openNewGame() {
    isChoosingNew = true;
    showView('start');
  },
};
