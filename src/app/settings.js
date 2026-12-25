// Your settings, and the four amounts of help the coach can give.

import { store } from './browser.js';

export const JUST_PLAY = 1;
export const WARN_ME = 2;
export const GUIDE_ME = 3;
export const SHOW_ME = 4;

/** What each amount of help is called and does. */
export const HELP = {
  [JUST_PLAY]: {
    name: 'Just play',
    summary: 'Quiet unless asked',
    detail: 'No comments during the game. Ask for a hint if you want one. We look at it together afterwards.',
  },
  [WARN_ME]: {
    name: 'Warn me',
    summary: 'Warns of danger',
    detail: 'Speaks up when something of yours is in danger, and stops you before a blunder.',
  },
  [GUIDE_ME]: {
    name: 'Guide me',
    summary: 'A plan each turn',
    detail: 'Warnings, plus a plan for every move and the reason behind it.',
  },
  [SHOW_ME]: {
    name: 'Show me',
    summary: 'Acts it all out',
    detail: 'Pieces move by themselves to act out threats and ideas, and you see the strongest move.',
  },
};

export const settings = {
  level: 3,
  color: 'r', // 'w', 'b' or 'r' for random
  tc: 'none', // the time limit: 'none', or minutes and seconds per move, as in '10+5'
  help: GUIDE_ME,
  ui: 'light', // or 'dark', or 'auto' to match the device
  theme: 'turquoise',
  pieces: 'meridian',
  evalbar: false, // the bar that shows who's winning
  sound: true,
  think: true, // the coach explains the opponent's moves
  slow: true, // the opponent uses the clock like a person
  ...store.get('settings', {}),
};

export const saveSettings = () => store.set('settings', settings);

/** `calm.matches` when the device is set to show less movement. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
