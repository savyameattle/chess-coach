// The buttons for choosing an opponent, a time limit, a colour and how much help you want. The start page and the menus both use them.

import { LEVELS } from '../coach/levels.js';
import { clamp } from '../coach/score.js';
import { oneOrMany } from '../coach/words.js';
import { parseTimeLimit, setTimeLimit, TIME_LIMITS } from './clock.js';
import { barsSVG } from './icons.js';
import { pieceSVG } from './look.js';
import { autoShow, drawGame, drawStrips, stopShowing } from './play_screen.js';
import { HELP, JUST_PLAY, saveSettings, settings } from './settings.js';
import { game } from './state.js';
import { saveUnfinished } from './unfinished_game.js';

const FASTEST_TO_LEARN = 5; // minutes for each side, counting what the moves add

/** Changes a setting when one of these buttons is pressed, and the game too if you're in one. Returns whether it was one of them. */
export function pressControl({ lv: level, tc: limit, st: step, hp: help, c: color }, { isInGame }) {
  if (level) {
    setLevel(Number(level), isInGame);
  } else if (limit || step) {
    if (step) {
      settings.tc = stepTimeLimit(settings.tc, step);
    } else {
      settings.tc = limit === 'own' ? ownTimeLimit() : limit;
    }
    if (isInGame) {
      setTimeLimit(settings.tc);
      drawStrips();
      saveUnfinished();
    }
  } else if (help) {
    setHelp(Number(help), isInGame);
  } else if (color) {
    settings.color = color;
  } else {
    return false;
  }
  saveSettings();
  return true;
}

function setLevel(level, isInGame) {
  settings.level = level;
  if (!isInGame || game.over) return;
  game.level = level;
  drawGame();
  saveUnfinished();
}

function setHelp(help, isInGame) {
  settings.help = help;
  if (!isInGame) return;
  stopShowing();
  game.shownAt = -1;
  game.hintAt = -1;
  drawGame();
  autoShow();
}

const isPreset = key => TIME_LIMITS.some(([preset]) => preset === key);
const ownTimeLimit = () => (isPreset(settings.tc) ? '15+10' : settings.tc);

/** `step` is the unit and the direction: 'm+' is more minutes, 's-' fewer seconds. The bigger the number, the bigger the steps. */
function stepTimeLimit(key, [unit, direction]) {
  const { base, inc } = parseTimeLimit(key);
  let minutes = base / 60000;
  let seconds = inc / 1000;
  const isUp = direction === '+';
  const sizeOf = (value, limits) => limits.find(([from]) => (isUp ? value >= from : value > from))[1];
  const sign = isUp ? 1 : -1;
  if (unit === 'm') {
    minutes +=
      sign *
      sizeOf(minutes, [
        [60, 15],
        [15, 5],
        [0, 1],
      ]);
  } else {
    seconds +=
      sign *
      sizeOf(seconds, [
        [10, 5],
        [-1, 1],
      ]);
  }
  return `${clamp(minutes, 1, 180)}+${clamp(seconds, 0, 60)}`;
}

export function opponentsHTML(level) {
  const buttons = LEVELS.map(
    ({ id, name, strength }) =>
      `<button data-lv="${id}" aria-pressed="${id === level}">${pieceSVG(id)}<span><b>${name}</b><small>${strength}</small></span></button>`,
  );
  const { name, blurb, tempo } = LEVELS[level - 1];
  return `<div class="bots" role="group" aria-label="Opponent">${buttons.join('')}</div><p class="note"><b>${name}.</b> ${blurb} ${tempo}</p><p class="note">With the coach helping, you can beat opponents who would beat you alone. To see how strong you are by yourself, set the coach to Just play.</p>`;
}

export function timesHTML(key) {
  const limit = parseTimeLimit(key);
  const isOwn = !!limit && !isPreset(key);
  const buttons = [...TIME_LIMITS, ['own', 'Custom']].map(
    ([preset, label]) =>
      `<button data-tc="${preset}" aria-pressed="${preset === key || (isOwn && preset === 'own')}">${label}</button>`,
  );
  const steppers = isOwn
    ? `<div class="own">${plusMinusHTML('m', limit.base / 60000, 'Minutes each')}${plusMinusHTML('s', limit.inc / 1000, 'Seconds added per move')}</div>`
    : '';
  const about = limit ? aboutLimit(limit) : 'Take as long as you like. You can add a clock at any point in the game.';
  return `<div class="chips" role="group" aria-label="Game length">${buttons.join('')}</div>${steppers}<p class="note">${about}</p>`;
}

const plusMinusHTML = (unit, value, label) =>
  `<div class="stepper"><span>${label}</span><button data-st="${unit}-" aria-label="Less">−</button><b>${value}</b><button data-st="${unit}+" aria-label="More">+</button></div>`;

function aboutLimit({ base, inc }) {
  const minutes = base / 60000;
  const seconds = inc / 1000;
  const total = seconds
    ? `, plus ${seconds} ${oneOrMany(seconds, 'second', 'seconds')} for every move you make`
    : `, so ${2 * minutes} at most in total`;
  const isTooFast = minutes + (seconds * 40) / 60 < FASTEST_TO_LEARN; // a game takes about 40 moves
  const warning = isTooFast
    ? " At this speed there's no time to look at what they could answer, and that habit is what stops most lost pieces. 10 minutes or more is better for learning."
    : '';
  return `${minutes} ${oneOrMany(minutes, 'minute', 'minutes')} each${total}. The clock waits while you read what the coach says.${warning}`;
}

export function helpHTML(help) {
  const isOn = help > JUST_PLAY;
  const buttons = Object.entries(HELP).map(
    ([amount, { name, detail }]) =>
      `<button data-hp="${amount}" aria-pressed="${Number(amount) === help}">${barsSVG(amount)}<span><b>${name}</b><small>${detail}</small></span></button>`,
  );
  const about = isOn
    ? 'What each one is for: a threat, a plan, an answer to you, or just a mistake.'
    : 'Off when you just play. You can still tap their move to ask.';
  const checkbox = switchHTML('think', "Explain the opponent's moves", about, {
    isOn: settings.think && isOn,
    isDisabled: !isOn,
  });
  return `<div class="helps" role="group" aria-label="How much help">${buttons.join('')}</div>${checkbox}`;
}

export function colorsHTML(color) {
  const buttons = [
    ['r', 'Random', ''],
    ['w', 'White', '<i class="disc "></i>'],
    ['b', 'Black', '<i class="disc b"></i>'],
  ].map(([key, label, disc]) => `<button data-c="${key}" aria-pressed="${key === color}">${disc}${label}</button>`);
  return `<div class="chips" role="group" aria-label="Your colour">${buttons.join('')}</div>`;
}

/** A setting you switch on or off. `name` is what it's called in `settings`. */
export function switchHTML(name, title, about, { isOn = settings[name], isDisabled = false } = {}) {
  const extra = name === 'think' ? ' think' : '';
  return `<label class="tg${extra}"><input type="checkbox" id="tg-${name}" data-t="${name}" ${isOn ? 'checked' : ''} ${isDisabled ? 'disabled' : ''}><span><b>${title}</b><small>${about}</small></span></label>`;
}
