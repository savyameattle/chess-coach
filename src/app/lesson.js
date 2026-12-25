// One lesson: a position where you have to find the move. Any move that's about as good as the best one counts.

import * as chess from '../engine/index.js';
import { PUZZLES } from '../coach/lessons.js';
import { winChance } from '../coach/score.js';
import { gainStory, story } from '../coach/stories.js';
import { escapeHtml, moveWords, paragraphs, pieceOn, uncapitalise } from '../coach/words.js';
import { Board, targetsFrom } from './board.js';
import { $, sleep } from './browser.js';
import { CoachPanel } from './coach_panel.js';
import { lastMoveOf } from './current_game.js';
import { isShowing, replaceDemo, stopDemo } from './demo.js';
import { markSolved } from './history.js';
import { dots3, I } from './icons.js';
import { whyNotAllowed } from './illegal_move.js';
import { playerHTML } from './player_strip.js';
import { calm } from './settings.js';
import { playSound } from './sound.js';
import { view } from './state.js';
import { hideToast, toast } from './toast.js';
import { showView } from './views.js';
import { askEngine } from './worker.js';

const BEST_MOVE_MS = 900;
const CHECK_MOVE_MS = 700;
const PAUSE = 900; // ms to see a move land before something else happens

/**
 * The lesson on the screen.
 * @type {?{puzzle: Object, back: ?Object, pos: Position, side: number, movesFound: number, moves: Array<string>, isDone: boolean,
 *     isBusy: boolean, hasSeenAnswer: boolean, hasTried: boolean, search: Promise<Object>, best: ?Object}}
 */
let lesson = null;
let lessonBoard = null;
let lessonCoach = null;

/**
 * @param {Object} puzzle One of PUZZLES, or one made from your own mistake.
 * @param {{from: string, name: string, go: function()}=} back Where you came from, so leaving takes you back there. Without it, that's
 *     the Learn page.
 */
export function startLesson(puzzle, back) {
  replaceDemo();
  if (view !== 'lesson') showView('lesson');
  const pos = new chess.Position(puzzle.fen);
  lesson = {
    puzzle,
    back,
    pos,
    side: pos.turn,
    movesFound: 0,
    moves: [],
    isDone: false,
    isBusy: false,
    hasSeenAnswer: false,
    hasTried: false,
    search: null, // the engine's look at the position
    best: null, // what came out of it
  };
  drawLesson();
  lookForBest(() => {
    if (!lesson.hasTried) showTask();
  });
  showTask();
}

function drawLesson() {
  const { side, pos, back } = lesson;
  const strip = playerHTML({ name: 'You', side, subtitle: side ? 'black, to move' : 'white, to move' });
  $('#v-lesson').innerHTML =
    `<div class="stage"><div class="abv"><button class="lk" data-lback>${I.prev}${back ? back.from : 'Learn'}</button></div><div class="s-board"><div id="trBoard"></div></div><div class="blw">${strip}</div><section class="coach" id="trCoach" aria-live="polite"></section></div>`;
  const canMove = () => !lesson.isDone && !lesson.isBusy;
  const onTouch = () => {
    hideToast();
    lessonCoach.stopAutoplay();
    if (isShowing(lessonCoach)) stopDemo();
  };
  lessonBoard = new Board($('#trBoard'), {
    isInteractive: true,
    canDraw: true,
    canMove: color => canMove() && color === lesson.side && lesson.pos.turn === color,
    targetsFrom: square => targetsFrom(lesson.pos, square),
    onMove: judgeAttempt,
    onIllegal(from, to, isDragged) {
      const reason = canMove() && whyNotAllowed(lesson.pos, from, to, isDragged);
      if (reason) toast(reason);
    },
    onDraw: onTouch,
    onTouch,
  });
  lessonCoach = new CoachPanel($('#trCoach'), lessonBoard, {
    getSide: () => lesson.side,
    getPosition: () => ({ pos: lesson.pos, last: lastMoveOf(lesson.pos) }),
    backLabel: 'Back to the lesson',
    onButton: onLessonButton,
  });
  lessonBoard.setSide(side);
  lessonBoard.setPosition(pos, { isInstant: true, isRebuilt: true });
}

/** Whether this is still the lesson on the screen. */
const isOpen = started => started === lesson && view === 'lesson';

/** Starts looking for the best move here. `onFound` is called if you haven't moved by then. */
function lookForBest(onFound) {
  const started = lesson;
  const { puzzle, moves } = lesson;
  lesson.best = null;
  lesson.search = askEngine('search', puzzle.fen, [...moves], { timeMs: BEST_MOVE_MS });
  lesson.search.then(best => {
    if (!isOpen(started) || !best.move) return;
    lesson.best = best;
    if (!lesson.isBusy) onFound();
  });
}

const showTask = () =>
  lessonCoach.show({
    id: `task${lesson.puzzle.id}`,
    tone: 'plan',
    title: lesson.puzzle.title,
    tabs: lessonTabs(),
    pos: lesson.pos,
  });

const taskTab = html => ({ key: 'task', title: 'The task', html });

/** What you can always ask, wherever you are in the lesson. */
function lessonTabs(task) {
  const { puzzle, best, pos, side } = lesson;
  const from = puzzle.isOwn ? escapeHtml(puzzle.from) : '';
  const list = [taskTab(task || paragraphs(escapeHtml(puzzle.prompt), from))];
  if (best) {
    const square = chess.moveFrom(pos.fromUci(best.move));
    const answer = { ...gainStory(pos, best.pv, side), base: pos.clone() };
    list.push(
      {
        key: 'clue',
        title: 'A clue',
        html: paragraphs(`Look at what your ${pieceOn(pos, square)} can do.`),
        marks: [[square, 'h']],
      },
      { key: 'answer', title: 'Show me', story: answer, tail: 'Watch it, then play it yourself.' },
    );
  }
  const title = puzzle.isOwn ? 'What to look for' : 'How it works';
  return [...list, { key: 'how', title, html: paragraphs(escapeHtml(puzzle.learn)) }];
}

// Your move

async function judgeAttempt(uci) {
  const started = lesson;
  const { pos, moves, puzzle } = lesson;
  if (lessonCoach.openKey === 'answer') lesson.hasSeenAnswer = true;
  lesson.isBusy = true;
  const move = pos.fromUci(uci);
  const before = pos.clone();
  const words = moveWords(pos, move);
  playInLesson(uci, true);
  lessonCoach.show({ tone: 'calm', title: words, body: `<p>Looking at it ${dots3}</p>` });
  const best = await lesson.search;
  if (!isOpen(started)) return;
  const attempt = { uci, move, words, before, answer: null, reply: best.pv[1] };
  let isRight = uci === best.move;
  if (!isRight || best.pv.length < 2) {
    attempt.answer = await askEngine('search', puzzle.fen, [...moves], { timeMs: CHECK_MOVE_MS });
    if (!isOpen(started)) return;
    attempt.reply = attempt.answer.move;
    isRight ||= isGoodEnough(-attempt.answer.score, best.score);
  }
  if (!isRight) {
    await putBackAttempt(attempt);
    return;
  }
  lesson.movesFound++;
  if (lesson.movesFound < (puzzle.steps || 1) && attempt.reply) {
    await playTheirReply(attempt);
  } else {
    finishLesson(attempt);
  }
}

/** A position made from your own game may not have a winning move, so there the move only has to be about as good. */
function isGoodEnough(score, bestScore) {
  const { isOwn } = lesson.puzzle;
  const allowed = isOwn ? 5 : 3; // percentage points of winning chance
  const isClose = winChance(score) >= winChance(bestScore) - allowed;
  return isClose && (isOwn || score >= 120 || bestScore < 120);
}

function playInLesson(uci, isYours) {
  const { pos, moves } = lesson;
  const move = pos.fromUci(uci);
  const last = [chess.moveFrom(move), chess.moveTo(move)];
  pos.make(move);
  moves.push(uci);
  lessonBoard.setMarks([]);
  lessonBoard.setPosition(pos, { last });
  lessonBoard.drawing.afterMove(...last, isYours);
  playSound(isYours && chess.isCapture(move) ? 'capture' : 'move');
}

/** Puts the piece back and shows why the move doesn't work. */
async function putBackAttempt({ move, words, before, answer }) {
  const started = lesson;
  const { pos, moves, movesFound } = lesson;
  const failure = answer.move ? whyItFails(before, move, answer) : null;
  const last = [chess.moveFrom(move), chess.moveTo(move)];
  lessonBoard.setBadge(last[1], 'mistake');
  await sleep(PAUSE);
  if (!isOpen(started)) return;
  pos.unmake();
  moves.pop();
  lesson.isBusy = false;
  lesson.hasTried = true;
  lessonBoard.drawing.restore();
  lessonBoard.setPosition(pos);
  const isLosing = !!failure?.result;
  const why = isLosing
    ? { key: 'next', title: 'What happens', story: failure, last, tail: 'Your turn again. Try something else.' }
    : {
        key: 'x',
        title: 'Why?',
        html: paragraphs("It doesn't lose anything, but it misses the best chance here. Your turn again."),
      };
  lessonCoach.show({
    tone: 'danger',
    title: isLosing ? `${words} doesn't work` : `There's a better move than ${uncapitalise(words)}`,
    pos: before,
    tabs: [why, ...lessonTabs()],
    buttons: movesFound ? [{ act: 'retry', label: 'Start over' }] : [],
  });
  if (isLosing && !calm.matches) lessonCoach.showOnBoard({ isAsked: true, isAuto: true });
}

/** What they can do after your move, as a story. */
function whyItFails(before, move, { pv }) {
  const { pos, side } = lesson;
  const taken = [];
  if (chess.isCapture(move)) {
    taken.push(chess.isEnPassant(move) ? chess.PAWN : chess.typeAt(before, chess.moveTo(move)));
  }
  return { ...story(pos, pv, { you: side, want: 'lose', max: 5, pre: taken }), base: pos.clone() };
}

async function playTheirReply({ move, words, reply }) {
  const started = lesson;
  lessonCoach.show({ tone: 'good', title: `${words}, yes`, body: `<p>Now see what they do ${dots3}</p>` });
  lessonBoard.setBadge(chess.moveTo(move), 'best');
  await sleep(PAUSE);
  if (!isOpen(started)) return;
  const { pos } = lesson;
  const theirWords = moveWords(pos, pos.fromUci(reply)).toLowerCase();
  playInLesson(reply, false);
  const showSecondTask = () => {
    const task = `${escapeHtml(words)} was right. They answered with ${theirWords}.`;
    lessonCoach.show({
      id: 'second',
      tone: 'good',
      title: 'Right. Now finish it',
      tabs: lessonTabs(paragraphs(task, 'Now finish it: what can you win?')),
      pos,
    });
  };
  lookForBest(() => {
    if (lessonCoach.message.id === 'second') showSecondTask();
  });
  lesson.isBusy = false;
  showSecondTask();
}

function finishLesson({ move, words }) {
  const { puzzle, hasSeenAnswer, back } = lesson;
  lesson.isDone = true;
  lesson.isBusy = false;
  if (!hasSeenAnswer) markSolved(puzzle.id);
  const next = nextPuzzle();
  const leave = back ? `Back to ${back.name}` : 'Back to Learn';
  const seen = hasSeenAnswer
    ? '<p>You watched the answer first, so it stays on your list. Try it again another day.</p>'
    : '';
  lessonCoach.show({
    tone: 'good',
    title: `Solved: ${uncapitalise(words)}`,
    body: `<p>${escapeHtml(puzzle.done || puzzle.learn)}</p>${seen}`,
    buttons: [
      ...(next ? [{ act: 'next', label: `Next: ${next.title.toLowerCase()}`, isMain: true }] : []),
      { act: 'learn', label: leave, isMain: !next },
    ],
  });
  lessonBoard.setBadge(chess.moveTo(move), 'best');
}

/** The one after this in the list. Lessons from your own mistakes aren't in it. */
function nextPuzzle() {
  const i = PUZZLES.findIndex(({ id }) => id === lesson.puzzle.id);
  return i < 0 ? undefined : PUZZLES[i + 1];
}

function onLessonButton(action) {
  if (action === 'retry') startLesson(lesson.puzzle, lesson.back);
  if (action === 'learn') leaveLesson();
  if (action === 'next') startLesson(nextPuzzle());
}

export function leaveLesson() {
  if (lesson.back) {
    lesson.back.go();
  } else {
    showView('learn');
  }
}

export const lessonPage = {
  redraw() {
    lessonBoard.applyTheme();
    lessonCoach.redraw();
  },
};
