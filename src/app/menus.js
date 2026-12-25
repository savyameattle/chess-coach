// The menus and the settings, all shown in the window from dialog.js.

import * as chess from '../engine/index.js';
import { $ } from './browser.js';
import { bankTime, clockLeft, formatClock, hold, timeLimitWords, unhold } from './clock.js';
import { isPlaying, opponent, shownPosition } from './current_game.js';
import { replaceDemo } from './demo.js';
import { closeDialog, openDialog } from './dialog.js';
import { I } from './icons.js';
import { applyLightOrDark, PIECE_SETS, THEMES } from './look.js';
import { miniBoardSVG } from './mini_board.js';
import { resign } from './play.js';
import { drawBadge, drawScore, drawStrips } from './play_screen.js';
import { HELP, saveSettings, settings, WARN_ME } from './settings.js';
import { helpHTML, opponentsHTML, pressControl, switchHTML, timesHTML } from './setup_controls.js';
import { board, coach, game, pos, view } from './state.js';
import { saveUnfinished } from './unfinished_game.js';
import { applyLook, pages, showView } from './views.js';

const FIVE_MINUTES = 300000; // ms
const DONE = '<button class="btn pri" data-x>Done</button>';

const MENUS = {
  menu: gameMenu,
  resign: resignMenu,
  help: helpMenu,
  bot: opponentMenu,
  time: timeMenu,
  look: settingsMenu,
};

let openMenuName = '';

export function openMenu(name) {
  openMenuName = name;
  openDialog(MENUS[name]());
}

const isInGame = () => isPlaying() && view === 'play';

// What's in them

/** A line that leads somewhere. `action` is what happens: see ACTIONS. */
function menuRowHTML(action, title, about = '', { leadsOn = true, style = '' } = {}) {
  const small = about ? `<small>${about}</small>` : '';
  return `<button class="mrow ${style}" data-m="${action}"><span><b>${title}</b>${small}</span>${leadsOn ? I.next : ''}</button>`;
}

function gameMenu() {
  const onlyOnPhones = { style: 'ph' }; // elsewhere they're at the top of the page
  const inGame = [];
  if (isInGame()) {
    const { name, strength } = opponent();
    inGame.push(menuRowHTML('help', 'How much help', HELP[settings.help].name));
    if (!game.practice) inGame.push(menuRowHTML('time', 'Time limit', timeLimitWords(game.clock?.key)));
    inGame.push(menuRowHTML('bot', 'Opponent', `${name}, ${strength.toLowerCase()}`));
  }
  const whenInGame = text => (isInGame() ? text : '');
  const rows = [
    ...inGame,
    menuRowHTML('flip', 'Turn the board around', '', { leadsOn: false }),
    menuRowHTML('look', 'Board, pieces and sound'),
    menuRowHTML('new', 'New game', whenInGame('You can come back to this one until you start another')),
    whenInGame(menuRowHTML('resign', 'Resign', 'It counts as a loss', { leadsOn: false })),
    menuRowHTML('learn', 'Go to Learn', whenInGame('Your game waits for you'), onlyOnPhones),
    menuRowHTML('progress', 'Go to Progress', whenInGame('Your game waits for you'), onlyOnPhones),
  ];
  return { title: 'This game', body: rows.join('') };
}

function resignMenu() {
  const isAhead = settings.help >= WARN_ME && game.advice?.analysis.score > 200;
  return {
    title: 'Resign this game?',
    body: `<p class="note">${isAhead ? "You're ahead right now. " : ''}It counts as a loss. You can still go through it afterwards.</p>`,
    foot: '<button class="btn" data-x>Keep playing</button><button class="btn pri" data-m="resign!">Resign</button>',
  };
}

function helpMenu() {
  return { title: 'How much should the coach help?', body: helpHTML(settings.help), foot: DONE };
}

function opponentMenu() {
  const body = isInGame()
    ? `${opponentsHTML(game.level)}<p class="note">Changes from their next move.</p>`
    : opponentsHTML(settings.level);
  return { title: 'Opponent', body, foot: DONE };
}

function timeMenu() {
  const clock = isInGame() ? game.clock : null;
  let key = isInGame() ? 'none' : settings.tc;
  if (clock) key = clock.key;
  const slow = switchHTML(
    'slow',
    'Opponent uses the clock like a person',
    'In timed games, easy moves are quick, hard ones take longer, and they rush when time is short. Without a clock they always answer right away.',
  );
  return { title: 'Time limit', body: (clock ? clocksHTML(clock) : '') + timesHTML(key) + slow, foot: DONE };
}

function clocksHTML({ holds }) {
  const clock = (name, side) => `<div><small>${name}</small><b>${formatClock(clockLeft(side))}</b></div>`;
  const clocks = clock(opponent().name, game.userColor ^ 1) + clock('You', game.userColor);
  const pause = holds.has('pause') ? 'Resume' : 'Pause';
  return `<div class="now">${clocks}<button class="btn sm" data-m="pause">${pause}</button><button class="btn sm" data-m="plus">Add 5 minutes each</button></div><h3>Or start a new limit from here</h3>`;
}

function settingsMenu() {
  const themes = THEMES.map(theme => {
    const picture = miniBoardSVG('8/8/8/2n1p3/3PN3/8/8/8 w - - 0 1', chess.WHITE, [], theme);
    const closeUp = picture.replace('viewBox="0 0 800 800"', 'viewBox="200 200 400 400"');
    return `<button data-th="${theme.id}" aria-pressed="${settings.theme === theme.id}">${closeUp}${theme.name}</button>`;
  });
  const pieceSets = Object.entries(PIECE_SETS).map(([id, { name }]) => {
    const pieces = ['wn', 'wq', 'bk'].map(piece => `<svg viewBox="0 0 90 90"><use href="#pc-${id}-${piece}"/></svg>`);
    return `<button data-ps="${id}" aria-pressed="${settings.pieces === id}"><span class="bx">${pieces.join('')}</span>${name}</button>`;
  });
  const lightOrDark = [
    ['light', 'Light'],
    ['dark', 'Dark'],
    ['auto', 'Match my device'],
  ].map(([id, name]) => `<button data-ui="${id}" aria-pressed="${settings.ui === id}">${name}</button>`);
  const sound = switchHTML('sound', 'Sound', 'A soft click for moves and captures.');
  const scoreBar = switchHTML(
    'evalbar',
    "Who's winning",
    'A bar beside the board. The light part is White and the dark part is Black, with the score: +2 means White is about two pawns ahead, \u22122 means Black is.',
  );
  return {
    title: 'Settings',
    body: [
      `<h3>Board</h3><div class="themes">${themes.join('')}</div>`,
      `<h3>Pieces</h3><div class="psets">${pieceSets.join('')}</div>`,
      `<h3>Light or dark</h3><div class="chips">${lightOrDark.join('')}</div>`,
      `<h3>Extras</h3>${sound}${scoreBar}<details class="cred"><summary>Who drew the pieces</summary>${creditsHTML()}</details>`,
    ].join('\n  '),
    foot: DONE,
  };
}

/** The licences of the pieces ask for this. THIRD_PARTY.md says the same. */
function creditsHTML() {
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  const apache = link('https://www.apache.org/licenses/LICENSE-2.0', 'Apache 2.0');
  const w3c = link('https://www.w3.org/copyright/software-license-2002/', 'W3C Software Notice and License');
  return [
    '<p><b>Meridian</b> is by Martin Sedlák and is in the public domain.</p>',
    `<p><b>Gnome</b> is based on original work of Max Froumentin, for the GNOME project. Copyright © 1994-2002 World Wide Web Consortium (Massachusetts Institute of Technology, Institut National de Recherche en Informatique et en Automatique, Keio University). All Rights Reserved. ${w3c}. Colours changed.</p>`,
    `<p><b>Chessnut</b> is copyright 2015 Alexis Luengas, ${apache}. Colours changed.</p>`,
    `<p><b>Material</b> is by Pictogrammers, ${apache}. Colours changed and an outline added.</p>`,
  ].join('');
}

// Leaving a game

let doNext = null;

/** Does `next`, but asks first if you'd lose the game you're in. */
export function leaveGame(next) {
  if (!isPlaying() || game.moves.length < 2) {
    next();
    return;
  }
  doNext = next;
  const what = game.practice ? 'Your practice game' : `Your game against ${opponent().name}`;
  openDialog({
    title: 'Leave your game?',
    body: `<p class="note">${what} is on move ${pos.full}. If you start something new, that game is gone.</p>`,
    foot: '<button class="btn" data-m="leave!">Start the new one</button><button class="btn pri" data-m="stay">Back to my game</button>',
  });
}

// What the buttons do

/** These leave the window open. */
const ACTIONS_INSIDE = {
  help: () => openMenu('help'),
  time: () => openMenu('time'),
  bot: () => openMenu('bot'),
  look: () => openMenu('look'),
  resign: () => openMenu('resign'),
  pause() {
    if (game.clock.holds.has('pause')) {
      unhold('pause');
    } else {
      hold('pause');
    }
    openMenu('time');
  },
  plus() {
    bankTime();
    game.clock.t = game.clock.t.map(left => left + FIVE_MINUTES);
    saveUnfinished();
    openMenu('time');
    drawStrips();
  },
};

/** These close it. */
const ACTIONS = {
  flip: flipBoard,
  new: () => pages.start.openNewGame(),
  learn: () => showView('learn'),
  progress: () => showView('progress'),
  'resign!': resign,
  stay() {
    if (view !== 'play') showView('play');
  },
  'leave!': () => doNext(),
};

function flipBoard() {
  replaceDemo();
  board.setSide(board.side ^ 1);
  const { pos: shown, last } = shownPosition();
  board.setPosition(shown, { last, isInstant: true });
  coach.redraw();
  drawBadge();
  drawScore();
}

function onMenuPress(event) {
  const button = event.target.closest('button');
  const isOutside = event.target === event.currentTarget;
  if (isOutside || button?.matches('[data-x]')) {
    closeDialog();
    return;
  }
  if (!button) return;
  const { m: action, th: theme, ps: pieces, ui, st: step, tc: limit } = button.dataset;
  if (action in ACTIONS_INSIDE) {
    ACTIONS_INSIDE[action]();
    return;
  }
  if (action) {
    closeDialog();
    ACTIONS[action]();
    return;
  }
  const isChangingClock = view === 'play' && game.clock && (step || limit === 'own');
  if (isChangingClock) settings.tc = game.clock.key; // starts from the limit you see, not the one in the settings
  if (pressControl(button.dataset, { isInGame: view === 'play' })) {
    openMenu(openMenuName);
    if (view === 'start') pages.start.update();
    return;
  }
  if (theme || pieces) {
    if (theme) settings.theme = theme;
    if (pieces) settings.pieces = pieces;
    saveSettings();
    applyLook();
  } else if (ui) {
    settings.ui = ui;
    saveSettings();
    applyLightOrDark();
  } else {
    return;
  }
  const { scrollTop } = $('#modal .sb');
  openMenu('look');
  $('#modal .sb').scrollTop = scrollTop;
}

/** One of the switches made by switchHTML. */
function onSwitch({ target }) {
  const name = target.dataset.t;
  settings[name] = target.checked;
  saveSettings();
  if (name === 'think' && view === 'play') coach.drawStory();
  if (name !== 'evalbar') return;
  drawScore();
  if (view !== 'play') pages[view].drawScore?.();
}

export function wireMenus() {
  $('#modal').addEventListener('click', onMenuPress);
  $('#modal').addEventListener('change', onSwitch);
}
