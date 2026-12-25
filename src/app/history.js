// Finished games and solved lessons. They are saved in this browser and nowhere else.

import { reportOf } from '../coach/report.js';
import { store } from './browser.js';

const MOST_GAMES = 40;

const games = store.get('games', []); // newest first

export const savedGames = () => games;
export const savedGame = id => games.find(game => game.id === id);

/** Your last ten games that were long enough to learn from, newest first. */
export const recentGames = () => games.filter(game => !game.practice && reportOf(game).moveCount >= 6).slice(0, 10);

const solved = new Set(store.get('solved', []));

export const isSolved = lessonId => solved.has(lessonId);

export function markSolved(lessonId) {
  solved.add(lessonId);
  store.set('solved', [...solved]);
}

export function saveFinishedGame(game) {
  const finished = finishedGame(game);
  const i = games.findIndex(other => other.id === game.id);
  if (i >= 0) {
    games[i] = finished;
  } else {
    games.unshift(finished);
  }
  saveHere();
}

/** The parts of a game worth keeping, without what was only for the screen. */
export const finishedGame = game => ({
  id: game.id,
  date: game.date,
  fen0: game.fen0,
  moves: game.moves,
  sans: game.sans,
  userColor: game.userColor,
  level: game.level,
  result: game.result,
  reason: game.reason,
  recs: game.recs,
  evals: game.evals,
  practice: game.practice,
  over: true,
  report: game.report,
  caught: game.caught,
  tc: game.clock ? game.clock.key : null,
  opp: game.opp,
  helped: game.helped,
});

const saveHere = () => store.set('games', games.slice(0, MOST_GAMES));
