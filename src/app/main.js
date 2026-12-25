// Starts the app: makes the board and the coach, and connects the buttons and the keys.

import * as chess from '../engine/index.js';
import { askTyped } from './ask_coach.js';
import { Board, targetsFrom } from './board.js';
import { positionIfYouPassed, setDrawMode, setTryMode } from './board_modes.js';
import { $, $$ } from './browser.js';
import { doneReading, whenTimeIsUp, wireClocks } from './clock.js';
import { onCoachButton } from './coach_actions.js';
import { answerQuestion } from './coach_answers.js';
import { CoachPanel } from './coach_panel.js';
import { isPlaying, isYourTurn, opponent, shownPly, shownPosition } from './current_game.js';
import { isShowing, stopDemo } from './demo.js';
import { closeDialog, keepTabInDialog } from './dialog.js';
import { whyNotAllowed } from './illegal_move.js';
import { lastMovesHTML } from './last_moves.js';
import { learnPage } from './learn.js';
import { leaveLesson, lessonPage } from './lesson.js';
import { applyLightOrDark, definePieces } from './look.js';
import { backToGame, lookAt } from './look_back.js';
import { openMenu, wireMenus } from './menus.js';
import { keepInView } from './move_list.js';
import { carryOn, endGame, playYourMove, undo } from './play.js';
import { closeMoveList, drawBadge, drawMoves, holdWhileYouRead, playPage, stopShowing } from './play_screen.js';
import { progressPage } from './progress.js';
import { resumeGame } from './resume.js';
import { drawReviewGraph, reviewPage, showPly } from './review.js';
import { startPage, wireStartPage } from './start_page.js';
import { board, coach, game, pos, reviewPly, setBoard, setCoach, view } from './state.js';
import { hideToast, toast } from './toast.js';
import { wireTooltips } from './tooltips.js';
import { unfinishedGame } from './unfinished_game.js';
import { pages, showView } from './views.js';
import { startEngine } from './worker.js';

function start() {
  Object.assign(pages, {
    start: startPage,
    play: playPage,
    learn: learnPage,
    lesson: lessonPage,
    progress: progressPage,
    game: reviewPage,
  });
  whenTimeIsUp(endGame);
  wireTooltips();
  definePieces();
  startEngine();
  applyLightOrDark();
  setBoard(makeBoard());
  setCoach(makeCoach());
  wireClocks();
  wireStartPage();
  wireMenus();
  wireTopBar();
  wirePlayButtons();
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  const saved = unfinishedGame();
  if (saved?.moves?.length) showView('play');
  if (!saved?.moves?.length || !resumeGame(saved)) showView('start');
}

function makeBoard() {
  const onTouch = () => {
    coach.stopAutoplay();
    hideToast();
    doneReading();
    stopDemo();
  };
  return new Board($('#board'), {
    isInteractive: true,
    canDraw: true,
    canMove: side => isYourTurn() && (side === game.userColor || (game.isTrying && !pos.inCheck())),
    targetsFrom(square) {
      const isYours = chess.sideAt(pos, square) === game.userColor;
      return targetsFrom(isYours ? pos : positionIfYouPassed(), square);
    },
    onMove: uci => playYourMove(uci),
    onDraw: onTouch,
    onTouch() {
      const wasShowing = isShowing();
      onTouch();
      if (game && game.wait !== null && !wasShowing) {
        toast(`${opponent().name} is waiting. Press "Carry on" when you've finished reading.`);
      }
    },
    onIllegal(from, to, isDragged) {
      const reason = isYourTurn() && whyNotAllowed(pos, from, to, isDragged);
      if (reason) toast(reason);
    },
  });
}

const makeCoach = () =>
  new CoachPanel($('#coach'), board, {
    getSide: () => game.userColor,
    getPosition: shownPosition,
    backLabel: 'Back to the game',
    hasClock: true,
    getStory: lastMovesHTML,
    drawBadge,
    onButton: onCoachButton,
    onReading() {
      // The answer is drawn after this, and that's what you'll be reading.
      setTimeout(() => isYourTurn() && holdWhileYouRead(), 0);
    },
    onTyped: askTyped,
    answer: answerQuestion,
    isTrying: () => game.isTrying,
    onTryMove: () => setTryMode(!game.isTrying),
  });

function wireTopBar() {
  for (const button of $$('.nav button')) {
    const { v: page } = button.dataset;
    button.onclick = () => showView(page === 'play' && !isPlaying() ? 'start' : page);
  }
  $('#bSet').onclick = () => openMenu('look');
  // Buttons on any page that lead to another one.
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-v2],[data-lback]');
    if (!button) return;
    if (button.dataset.v2) {
      showView(button.dataset.v2);
    } else {
      leaveLesson();
    }
  });
}

/** What the buttons around the board do, by id. */
const PLAY_BUTTONS = {
  tUndo: undo,
  tDraw: () => setDrawMode(!board.isDrawMode),
  tMoves() {
    stopShowing();
    $('#stage').classList.toggle('list');
    drawMoves();
  },
  tQuit() {
    if (isPlaying()) {
      openMenu('resign');
    } else {
      showView('start');
    }
  },
  mBack: closeMoveList,
  mPrev: () => lookAt(shownPly() - 1),
  mNext: () => lookAt(shownPly() + 1),
};

function wirePlayButtons() {
  $('#stage').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { sheet: menu, act: action, go2: way, ply } = button.dataset;
    if (menu) openMenu(menu);
    PLAY_BUTTONS[button.id]?.();
    if (ply && button.closest('#moveList')) lookAt(Number(ply));
    if (button.closest('#rMe') && (way || action)) {
      onCoachButton(action, button.dataset);
      $(`#rMe [data-go2="${way}"]`)?.focus({ preventScroll: true });
    }
  });
}

function onKey(event) {
  const { key, target } = event;
  if (!$('#modal').hidden) {
    if (key === 'Escape') closeDialog();
    if (key === 'Tab') keepTabInDialog(event);
    return;
  }
  if (target.closest('input,select,textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (stepThroughGame(key === 'ArrowLeft' ? -1 : 1)) event.preventDefault();
  } else if (key === 'Enter' && view === 'play' && game && game.wait !== null && !target.closest('button')) {
    carryOn();
    event.preventDefault();
  } else if (key === 'Escape' && view === 'play') {
    onEscape();
  }
}

/** Returns whether there's a game to step through on this page. */
function stepThroughGame(steps) {
  if (view === 'game') {
    showPly(reviewPly + steps);
    return true;
  }
  if (view !== 'play' || !game || !game.moves.length) return false;
  const ply = shownPly() + steps;
  if (ply >= -1 && ply < game.moves.length) lookAt(ply);
  return true;
}

/** Closes whatever is on top: what the coach shows, then your arrows, then the list of moves, then an earlier move. */
function onEscape() {
  const isLatest = !game || shownPly() === game.moves.length - 1;
  if (isShowing()) {
    stopDemo();
  } else if (board.isDrawMode) {
    setDrawMode(false);
  } else if (!board.drawing.isEmpty) {
    board.drawing.erase();
  } else if ($('#stage').matches('.list') && isLatest) {
    closeMoveList();
  } else {
    backToGame();
  }
}

function onResize() {
  if (view === 'game') drawReviewGraph();
  if (view === 'play') keepInView($('#moveList'));
}

start();
