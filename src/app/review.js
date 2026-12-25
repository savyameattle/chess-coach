// Going through one finished game, move by move.

import * as chess from '../engine/index.js';
import { SLIPS } from '../coach/grades.js';
import { opponentOf } from '../coach/levels.js';
import { moveNumber, positionAt } from '../coach/lines.js';
import { feedbackMessage, theirMoveMessage } from '../coach/move_messages.js';
import { addLookBackQuestions } from '../coach/questions.js';
import { reportOf } from '../coach/report.js';
import { clamp } from '../coach/score.js';
import { mindMessage } from '../coach/their_move.js';
import { Board } from './board.js';
import { $, $$ } from './browser.js';
import { answerQuestion } from './coach_answers.js';
import { CoachPanel } from './coach_panel.js';
import { lastMoveOf } from './current_game.js';
import { isActingOut, isShowing, replaceDemo, stopDemo } from './demo.js';
import { costliestMoves, costliestMovesHTML, dateOf, howYouPlayed, moveWordsAt, resultWord } from './game_words.js';
import { dots3, I } from './icons.js';
import { startLesson } from './lesson.js';
import { keepInView, movesHTML } from './move_list.js';
import { lessonFromMistake } from './own_mistakes.js';
import { stepperHTML } from './player_strip.js';
import { drawScoreBar, scoreAfter } from './score_bar.js';
import { drawScoreGraph } from './score_graph.js';
import { calm } from './settings.js';
import { startGame } from './start_game.js';
import { reviewed, reviewPly, setReviewed, setReviewPly, view } from './state.js';
import { showView } from './views.js';
import { askEngine } from './worker.js';

const LOOK_MS = 500;

let reviewBoard = null;
let reviewCoach = null;

/**
 * Opens a finished game.
 * @param {Game} game
 * @param {number=} ply The move to start at. Without it, the first one worth another look.
 * @param {string=} tabKey The tab to open there.
 */
export function openReview(game, ply, tabKey) {
  setReviewed(game);
  game.caught ||= {}; // the first saved games don't have these
  game.opp ||= {};
  game.evals ||= {};
  showView('game');
  drawReviewPage();
  setReviewPly(-1);
  showPly(ply ?? costliestMoves(game)[0]?.ply ?? 0, { isJump: true, tabKey });
}

function drawReviewPage() {
  const page = $('#v-game');
  const moments = costliestMovesHTML(reviewed);
  page.innerHTML = `<div class="stage"><div class="abv"><button class="lk" data-v2="progress">${I.prev}Progress</button><span class="sub">${resultWord(reviewed)} against ${opponentOf(reviewed).name}, ${dateOf(reviewed)}</span></div><div class="s-board"><div id="rvBoard"></div><button class="evalbar" id="rvBar" hidden><i></i><b></b></button></div><div class="blw" id="rvNav"></div><section class="coach" id="rvCoach" aria-live="polite"></section></div>
  <div class="under"><div class="page"><section class="ch"><div class="chh"><h2>The whole game</h2><p>${howYouPlayed(reportOf(reviewed))}.</p></div><div><svg id="rvGraph" preserveAspectRatio="none" role="img" aria-label="Who was ahead, move by move"></svg><small>Above the line you were ahead, below it they were. Tap anywhere to jump there.</small></div></section>
  ${moments && `<section class="ch rvm"><div class="chh"><h2>Moves worth another look</h2></div><div class="moments">${moments}</div></section>`}
  <section class="ch"><div class="chh"><h2>All moves</h2></div><div class="mlist" id="rvMoves"></div></section></div></div>`;
  page.onclick = onReviewPress;
  const onTouch = () => {
    reviewCoach.stopAutoplay();
    if (isShowing(reviewCoach)) stopDemo();
  };
  reviewBoard = new Board($('#rvBoard'), { canDraw: true, onDraw: onTouch, onTouch });
  reviewBoard.setSide(reviewed.userColor);
  reviewCoach = new CoachPanel($('#rvCoach'), reviewBoard, {
    getSide: () => reviewed.userColor,
    getPosition: reviewedPosition,
    backLabel: 'Back to this move',
    drawBadge: drawReviewBadge,
    onButton: onReviewButton,
    answer: answerQuestion,
  });
}

function reviewedPosition() {
  const pos = positionAt(reviewed.fen0, reviewed.moves.slice(0, reviewPly + 1));
  return { pos, last: lastMoveOf(pos) };
}

/** Goes to a move. -1 is the starting position. */
export function showPly(ply, { isJump = false, tabKey } = {}) {
  reviewCoach.stopAutoplay();
  replaceDemo();
  const target = clamp(ply, -1, reviewed.moves.length - 1);
  const isInstant = isJump || Math.abs(target - reviewPly) > 1;
  setReviewPly(target);
  const { pos, last } = reviewedPosition();
  reviewBoard.drawing.erase();
  reviewBoard.setMarks([]);
  reviewBoard.setPosition(pos, { last, isInstant });
  reviewCoach.show(reviewMessage(), tabKey);
  drawReviewBadge();
  drawReviewScore();
  drawSteps();
  const list = $('#rvMoves');
  list.innerHTML = movesHTML(reviewed, target, true);
  keepInView(list);
  for (const button of $$('.rvm [data-ply]')) button.classList.toggle('on', Number(button.dataset.ply) === target);
  drawReviewGraph();
}

// What the coach says

/** @return {Message} */
function reviewMessage() {
  if (reviewPly < 0) {
    return {
      tone: 'calm',
      title: 'The start',
      body: '<p>Step through with the arrows under the board, or the left and right keys.</p>',
    };
  }
  const message = aboutReviewedMove();
  message.id = `r${reviewed.id}${reviewPly}`;
  // The board already shows the position they're about.
  for (const tab of message.tabs) if (!tab.story) delete tab.base;
  return message;
}

function aboutReviewedMove() {
  const game = reviewed;
  const ply = reviewPly;
  const record = game.recs[ply];
  if (record) {
    const message = addLookBackQuestions(feedbackMessage(game, record, game.caught[ply]), game, ply, record);
    if (SLIPS.includes(record.cls)) message.buttons.push({ act: 'retry', label: 'Find a better move', isMain: true });
    message.buttons.push({ act: 'from', label: 'Play on from here' });
    return message;
  }
  const isYours = (ply + new chess.Position(game.fen0).turn) % 2 === game.userColor;
  if (isYours) return theirMoveMessage(game, ply, 'You');
  const message = addLookBackQuestions(mindMessage(game, ply, game.opp[ply]), game, ply);
  if (isKnown(game.opp[ply]) || reviewedPosition().pos.status().over) return message;
  lookInto(game, ply);
  return { ...message, tabs: [], body: `<p>Working out why ${dots3}</p>` };
}

/** Whether the engine has looked at the positions before and after their move. Older saved games don't have that. */
const isKnown = engineView => typeof engineView?.s === 'number' && typeof engineView.a === 'number';

const beingLookedInto = new Set(); // the engine views that are being filled in now

/** Works out what the engine should have known about a move of theirs, and then says what the move was for. */
async function lookInto(game, ply) {
  const engineView = (game.opp[ply] ??= {});
  if (beingLookedInto.has(engineView)) return;
  beingLookedInto.add(engineView);
  const [before, after] = await Promise.all([
    askEngine('search', game.fen0, game.moves.slice(0, ply), { timeMs: LOOK_MS }),
    askEngine('advise', game.fen0, game.moves.slice(0, ply + 1), { timeMs: LOOK_MS, closeMs: 1 }),
  ]);
  beingLookedInto.delete(engineView);
  if (!before.move || !after.move) return;
  const { threat } = after;
  Object.assign(engineView, {
    s: before.score,
    m: before.move,
    pv: before.pv.slice(0, 8),
    a: after.score,
    am: after.move,
    apv: after.pv.slice(0, 8),
    t: threat ? threat.pv.slice(0, 8) : null,
    ts: threat ? threat.score : null,
  });
  if (view === 'game' && reviewed === game && reviewPly === ply) reviewCoach.show(reviewMessage());
}

// Around the board

function drawSteps() {
  const hasMoments = costliestMoves(reviewed).length > 0;
  $('#rvNav').innerHTML = stepperHTML({
    label: reviewPly < 0 ? 'Start' : `Move ${moveNumber(reviewed.fen0, reviewPly)}`,
    isFirst: reviewPly < 0,
    isLast: reviewPly >= reviewed.moves.length - 1,
    extra: hasMoments ? '<button class="lk" data-go2="slip">Next one to look at</button>' : '',
  });
}

function drawReviewScore() {
  const { evals, moves, result, userColor } = reviewed;
  const moveCount = reviewPly + 1;
  drawScoreBar($('#rvBar'), {
    score: scoreAfter(evals, moveCount),
    side: userColor,
    result: moveCount === moves.length ? result : null,
    isWhiteBelow: userColor === chess.WHITE,
  });
}

function drawReviewBadge() {
  const record = reviewed.recs[reviewPly];
  if (record && !isActingOut(reviewCoach)) reviewBoard.setBadge(record.to, record.cls);
}

/** Also called when the window changes size, because the graph is as wide as the page. */
export const drawReviewGraph = () => drawScoreGraph($('#rvGraph'), reviewed, reviewPly, ply => showPly(ply));

// Buttons

function onReviewPress(event) {
  const button = event.target.closest('button');
  if (!button || button.closest('.coach')) return; // the coach has its own
  const { go2: way, ply } = button.dataset;
  if (way) {
    step(way);
    $(`#rvNav [data-go2="${way}"]`)?.focus({ preventScroll: true });
  }
  if (ply) {
    showPly(Number(ply));
    window.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  }
}

/** `way` is 'prev', 'next', or 'slip' for the next move that cost you something. After the last one it starts again. */
function step(way) {
  if (way === 'prev') showPly(reviewPly - 1);
  if (way === 'next') showPly(reviewPly + 1);
  if (way !== 'slip') return;
  const slips = Object.values(reviewed.recs)
    .filter(record => SLIPS.includes(record.cls))
    .map(record => record.ply)
    .sort((a, b) => a - b);
  if (slips.length) showPly(slips.find(ply => ply > reviewPly) ?? slips[0]);
}

function onReviewButton(action) {
  const game = reviewed;
  const ply = reviewPly;
  const record = game.recs[ply];
  if (action === 'retry') {
    const back = { from: 'Back to your game', name: 'your game', go: () => openReview(game, ply) };
    startLesson(lessonFromMistake(game, record), back);
  }
  if (action === 'from') playOnFrom(game, record);
}

/** Starts a practice game from the position before one of your moves. */
function playOnFrom(game, record) {
  const pos = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const words = moveWordsAt(game, record);
  startGame({
    fen0: pos.fen(),
    userColor: game.userColor,
    level: game.level,
    practice: {
      goal: `Do better than ${words}.`,
      title: `From move ${pos.full}`,
      blurb: `You're back in your earlier game, just before ${words}. Try a different way.`,
    },
  });
}

export const reviewPage = {
  open: openReview,
  drawScore: drawReviewScore,
  redraw() {
    reviewBoard.applyTheme();
    reviewCoach.redraw();
  },
};
