// The Learn page: every lesson in order, and the next one to do on top.

import * as chess from '../engine/index.js';
import { PRACTICE, PUZZLES } from '../coach/lessons.js';
import { LEVELS } from '../coach/levels.js';
import { escapeHtml } from '../coach/words.js';
import { $ } from './browser.js';
import { isSolved } from './history.js';
import { TICK } from './icons.js';
import { startLesson } from './lesson.js';
import { heroHTML, miniBoardSVG } from './mini_board.js';
import { lessonFromMistake, mistakesToFix } from './own_mistakes.js';
import { settings } from './settings.js';
import { startGame } from './start_game.js';

/**
 * @typedef {Object} Chapter
 * @property {string} title
 * @property {string} about
 * @property {Array<Item>} items
 *
 * @typedef {Object} Item A lesson or a practice game on the page.
 * @property {string} id
 * @property {string} title
 * @property {string} about
 * @property {string} fen
 * @property {number} side The colour at the bottom of its picture.
 * @property {Object=} lesson
 * @property {Object=} practice
 */

/** @return {Array<Chapter>} */
function chapters() {
  const own = mistakesToFix().map(({ game, record }) => {
    const lesson = lessonFromMistake(game, record);
    const { id, title, fen, from, note } = lesson;
    return { id, title, fen, about: `${from}. ${note}`, side: game.userColor, lesson };
  });
  const puzzles = PUZZLES.map(lesson => {
    const { id, title, fen, learn } = lesson;
    return { id, title, fen, about: `${learn.split('. ')[0]}.`, side: chess.WHITE, lesson };
  });
  const practiceGames = ids =>
    ids.map(id => {
      const practice = PRACTICE.find(game => game.id === id);
      return { id, title: practice.title, fen: practice.fen, about: practice.blurb, side: chess.WHITE, practice };
    });
  const yourMistakes = {
    title: 'Fix your own mistakes',
    about: own.length
      ? 'Positions from your own games where a better move was there. Find it this time.'
      : 'Moments from your games show up here to try again, once you have played one.',
    items: own,
  };
  const others = [
    { title: 'Win pieces', about: 'Nine ways to win a piece or give checkmate, one position each.', items: puzzles },
    {
      title: 'After the opening',
      about: `What to do once your pieces are out. You play these against ${LEVELS[settings.level - 1].name}, with the coach on.`,
      items: practiceGames(['pr-mid', 'pr-att']),
    },
    {
      title: 'Finish the game',
      about: 'You start ahead. Practise getting from there to checkmate.',
      items: practiceGames(['pr-q', 'pr-r', 'pr-kp', 'pr-pawn']),
    },
  ];
  return own.length ? [yourMistakes, ...others] : [...others, yourMistakes];
}

function drawLearnPage() {
  const all = chapters();
  const items = all.flatMap(chapter => chapter.items);
  const next = items.find(item => !isSolved(item.id));
  const top = next ? nextHTML(next, all, items) : allDoneHTML();
  const sections = all.map(chapter => chapterHTML(chapter, items)).join('');
  const page = $('#v-learn');
  page.innerHTML = `${top}
  <div class="page">${sections}
  ${QUESTIONS}</div>`;
  page.onclick = event => {
    const button = event.target.closest('[data-l]');
    if (button) openItem(items[button.dataset.l]);
  };
}

const nextHTML = (item, all, items) =>
  heroHTML({
    picture: miniBoardSVG(item.fen, item.side),
    kicker: `Next lesson: ${all.find(chapter => chapter.items.includes(item)).title.toLowerCase()}`,
    title: escapeHtml(item.title),
    text: `<p>${escapeHtml(item.about)}</p>`,
    buttons: `<button class="btn pri" data-l="${items.indexOf(item)}">Start</button>`,
  });

const allDoneHTML = () =>
  heroHTML({
    picture: miniBoardSVG(chess.START, chess.WHITE),
    title: "You've done every lesson",
    text: '<p>Play some games. Moments from them show up here to try again.</p>',
    buttons: '<button class="btn pri" data-v2="start">Play a game</button>',
  });

function chapterHTML({ title, about, items }, allItems) {
  const head = `<h2>${title}</h2><p>${about}</p>`;
  if (!items.length) return `<section class="ch"><div class="chh">${head}</div></section>`;
  const tiles = items.map(item => {
    const isDone = isSolved(item.id);
    const name = `${isDone ? `<i>${TICK}</i>` : ''}${escapeHtml(item.title)}`;
    return `<button data-l="${allItems.indexOf(item)}" class="${isDone ? 'ok' : ''}">${miniBoardSVG(item.fen, item.side)}<b>${name}</b></button>`;
  });
  const doneCount = items.filter(({ id }) => isSolved(id)).length;
  return `<section class="ch"><div class="chh">${head}<small>${doneCount} of ${items.length} done</small></div><div class="tiles">${tiles.join('')}</div></section>`;
}

const QUESTIONS =
  '<section class="ch"><div class="chh"><h2>Before every move</h2><p>Most lost pieces come from skipping one of these four questions.</p></div><ol class="four"><li>What does their last move attack?</li><li>Can I give check, take something, or threaten something?</li><li>Is any piece of mine without protection?</li><li>What does my move stop protecting?</li></ol></section>';

function openItem({ lesson, practice }) {
  if (lesson) {
    startLesson(lesson);
    return;
  }
  const { fen, id, title, blurb, goal } = practice;
  startGame({ fen0: fen, userColor: new chess.Position(fen).turn, practice: { id, title, blurb, goal } });
}

export const learnPage = { show: drawLearnPage, redraw: drawLearnPage };
