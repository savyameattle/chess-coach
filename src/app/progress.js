// The Progress page: what costs you most, what is getting better, and your past games.

import * as chess from '../engine/index.js';
import { findWeakSpots, HABITS, lastGames, moreAbout } from '../coach/habits.js';
import { opponentOf } from '../coach/levels.js';
import { positionAt } from '../coach/lines.js';
import { shortNote } from '../coach/notes.js';
import { reportOf } from '../coach/report.js';
import { escapeHtml } from '../coach/words.js';
import { $ } from './browser.js';
import { countWords, dateOf, goodCount, moveWordsAt, resultWord, whenAndWho } from './game_words.js';
import { recentGames, savedGame, savedGames } from './history.js';
import { I } from './icons.js';
import { startLesson } from './lesson.js';
import { heroHTML, miniBoardSVG } from './mini_board.js';
import { lessonFromMistake } from './own_mistakes.js';
import { openReview } from './review.js';
import { showView } from './views.js';

let weakSpots = []; // the ones on the page, in order, so the buttons know which one they belong to

function renderProgress() {
  const page = $('#v-progress');
  const games = savedGames();
  if (!games.length) {
    page.innerHTML = nothingYetHTML();
    return;
  }
  const recent = recentGames();
  weakSpots = findWeakSpots(recent);
  page.innerHTML = `${weakSpots.length ? worstHTML(weakSpots[0], recent) : nothingCostlyHTML(games[0], recent)}
  <div class="page">${otherWeakSpotsHTML(recent)}
  ${recent.length ? habitsHTML(recent) : ''}
  ${gamesHTML(games)}</div>`;
  page.onclick = onProgressPress;
}

function onProgressPress(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const { g: gameId, see, try: tryAgain } = button.dataset;
  if (gameId) openReview(savedGame(gameId));
  if (see) {
    const { game, record } = weakSpots[see].example;
    openReview(game, record.ply, record.caught ? 'tried' : '');
  }
  if (tryAgain) {
    const { game, record } = weakSpots[tryAgain].example;
    startLesson(lessonFromMistake(game, record), {
      from: 'Progress',
      name: 'Progress',
      go: () => showView('progress'),
    });
  }
}

const PLAY_BUTTON = '<button class="btn pri" data-v2="start">Play a game</button>';

function nothingYetHTML() {
  return heroHTML({
    picture: miniBoardSVG(chess.START, chess.WHITE),
    title: 'Play a game first',
    text: '<p>Then this page shows what cost you most, with the exact moment on the board and what to do about it.</p>',
    buttons: PLAY_BUTTON,
  });
}

function nothingCostlyHTML(lastGame, recent) {
  const position = lastGame.fen0 === chess.START ? positionAt(lastGame.fen0, lastGame.moves).fen() : chess.START;
  const title = recent.length ? 'Nothing is costing you much' : 'Play a longer game';
  const text = recent.length
    ? `No repeated problems in ${lastGames(recent.length)}. Try a stronger opponent.`
    : 'The games so far were too short to learn from. After six moves or more, this page can say what cost you.';
  return heroHTML({
    picture: miniBoardSVG(position, lastGame.userColor),
    title,
    text: `<p>${text}</p>`,
    buttons: PLAY_BUTTON,
  });
}

const howOften = (found, recent) =>
  `${found.weakSpot.describe(found.hits.length, lastGames(recent.length))} ${moreAbout(found, recent)}`;

function worstHTML(worst, recent) {
  const { title, tip } = worst.weakSpot;
  return heroHTML({
    picture: exampleSVG(worst.example),
    kicker: `What has cost you most in ${lastGames(recent.length)}`,
    title,
    text: `<p>${howOften(worst, recent)}</p><p>${exampleHTML(worst.example)}</p><p><b>Try this:</b> ${tip}</p>`,
    buttons:
      '<button class="btn pri" data-try="0">Try this position again</button><button class="btn" data-see="0">See what happened</button>',
  });
}

/** The position of the example: the piece that could be taken, or the move you made. */
function exampleSVG({ game, record }) {
  const line = game.moves.slice(0, record.ply);
  const { hang } = record;
  return miniBoardSVG(
    positionAt(game.fen0, hang ? [...line, record.uci] : line).fen(),
    game.userColor,
    hang
      ? [[hang.sq, '#eba79d']]
      : [
          [record.from, '#f5d3cd'],
          [record.to, '#eba79d'],
        ],
  );
}

function exampleHTML({ game, record }) {
  const what = `You ${record.caught ? 'tried' : 'played'} ${moveWordsAt(game, record)}`;
  return `<b>${whenAndWho(game, record)}.</b> ${what}: ${escapeHtml(shortNote(game, record))}.`;
}

function otherWeakSpotsHTML(recent) {
  const others = weakSpots.slice(1);
  if (!others.length) return '';
  const rows = others.map(
    (found, i) =>
      `<article class="leak"><button class="mb" data-see="${i + 1}" aria-label="See what happened">${exampleSVG(found.example)}</button><div><h3>${found.weakSpot.title}</h3><p>${howOften(found, recent)}</p><p><b>Try this:</b> ${found.weakSpot.tip}</p><div class="acts"><button class="btn" data-try="${i + 1}">Try it again</button><button class="btn" data-see="${i + 1}">See what happened</button></div></div></article>`,
  );
  const note = recent.length < 3 ? '<p>A few more games will make this more reliable.</p>' : '';
  return `<section class="ch"><div class="chh"><h2>Also costing you</h2>${note}</div><div class="leaks">${rows.join('')}</div></section>`;
}

function habitsHTML(recent) {
  const oldestFirst = [...recent].reverse();
  const rows = HABITS.map(habit => {
    const met = oldestFirst.map(game => habit.isMet(game.report));
    const known = oldestFirst.filter((game, i) => met[i] !== null);
    const dots = met.map(isMet => {
      if (isMet === null) return '<i class="na"></i>'; // it didn't come up in that game
      return `<i class="${isMet ? 'on' : ''}"></i>`;
    });
    const label = `${met.filter(Boolean).length} of ${known.length} games`;
    const total = known.length ? habit.total(known.map(game => game.report)) : "hasn't come up";
    return `<div class="habit"><span><b>${habit.title}</b><small>${habit.detail}</small></span><span class="dots" role="img" aria-label="${label}">${dots.join('')}</span><span class="val">${total}</span></div>`;
  });
  return `<section class="ch"><div class="chh"><h2>Habits that win games</h2><p>One dot per game, newest on the right. Filled means you did it.</p></div><div class="habits">${rows.join('')}</div></section>`;
}

function gamesHTML(games) {
  // The score counts the same games the list shows, short ones too, or it wouldn't match what you see
  const lately = games.filter(game => !game.practice).slice(0, 10);
  const countOf = result => lately.filter(game => reportOf(game).result === result).length;
  const drawn = countOf('draw');
  const score = `Lately: ${countOf('win')} won, ${countOf('loss')} lost${drawn ? `, ${drawn} drawn` : ''}. `;
  return `<section class="ch"><div class="chh"><h2>Your games</h2><p>${lately.length ? score : ''}Open one to go through it with the coach.</p></div><div class="lrows games">${games.slice(0, 30).map(gameRowHTML).join('')}</div></section>`;
}

function gameRowHTML(game) {
  const report = reportOf(game);
  const result = resultWord(game);
  const slips = countWords(report);
  const start = game.practice ? `${escapeHtml(game.practice.title)}. ` : '';
  const moves =
    report.moveCount > 2 ? `${goodCount(report)} of ${report.moveCount} moves good` : 'Too short to say much';
  return `<button data-g="${escapeHtml(game.id)}"><b class="${result}">${result}</b><span><b>${opponentOf(game).name}</b><small>${start}${moves}${slips ? `, ${slips}` : ''}</small></span><small>${dateOf(game)}</small>${I.next}</button>`;
}

export const progressPage = { show: renderProgress, redraw: renderProgress };
