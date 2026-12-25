// Playing a game: your moves, the opponent's moves, undoing and the end of the game.

import * as chess from '../engine/index.js';
import { SLIPS } from '../coach/grades.js';
import { positionAt } from '../coach/lines.js';
import { shortNote } from '../coach/notes.js';
import { reportOf } from '../coach/report.js';
import { baitCheck } from '../coach/their_move.js';
import { capitalise } from '../coach/words.js';
import { askAboutMove } from './ask_coach.js';
import { setDrawMode } from './board_modes.js';
import { newId } from './browser.js';
import {
  bankTime,
  clockLeft,
  doneReading,
  hold,
  newClock,
  now,
  parseTimeLimit,
  pressClock,
  startClock,
  stopClock,
  syncAway,
  unhold,
} from './clock.js';
import {
  canUndo,
  firstPly,
  isPlaying,
  isTheirs,
  isYourTurn,
  lastMoveOf,
  movesToUndo,
  opponent,
} from './current_game.js';
import { replaceDemo } from './demo.js';
import { moveWordsAt } from './game_words.js';
import { currentGoal } from './goal.js';
import { markSolved, saveFinishedGame } from './history.js';
import { judgeMove, situationBefore } from './judge_move.js';
import { chooseMove, timeToThink, waitWhileThinking } from './opponent.js';
import {
  autoShow,
  closeMoveList,
  drawCoach,
  drawGame,
  drawScore,
  holdWhileYouRead,
  stopShowing,
} from './play_screen.js';
import { calm, settings, SHOW_ME, WARN_ME } from './settings.js';
import { playSound } from './sound.js';
import { board, coach, game, gameVersion, outdate, pos, setGame, setPosition } from './state.js';
import { hurryOf, inHurry } from './thinking_time.js';
import { hideToast } from './toast.js';
import { clearUnfinished, saveUnfinished } from './unfinished_game.js';
import { askEngine } from './worker.js';

// Starting

/**
 * @param {Object=} options
 * @param {string=} options.fen0 The position to start from.
 * @param {number=} options.userColor Your colour. Without it, the one in the settings.
 * @param {number=} options.level
 * @param {Object=} options.practice The exercise this game is for.
 */
export function newGame({
  fen0 = chess.START,
  userColor = chosenColor(),
  level = settings.level,
  practice = null,
} = {}) {
  const limit = practice ? null : parseTimeLimit(settings.tc);
  setUpGame({
    fen0,
    userColor,
    level,
    practice,
    clock: limit && newClock(limit, ['start']),
    goal: practice ? null : currentGoal(),
  });
  startTurn();
  saveUnfinished();
}

function chosenColor() {
  if (settings.color === 'r') return Math.random() < 0.5 ? chess.WHITE : chess.BLACK;
  return settings.color === 'b' ? chess.BLACK : chess.WHITE;
}

/** Puts a game on the board. `known` is what's already decided about it: a lot for a saved game, little for a new one. */
export function setUpGame(known) {
  outdate();
  replaceDemo();
  setGame({
    id: newId(),
    date: Date.now(),
    fen0: chess.START,
    moves: [],
    sans: [],
    over: false,
    result: null,
    reason: '',
    recs: {},
    caught: {},
    evals: {},
    opp: {},
    practice: null,
    goal: null,
    wait: null,
    pieceLog: [],
    helped: 0,
    clock: null,
    viewing: null,
    explaining: null,
    stopped: null,
    isChecking: false,
    isBusy: false,
    isTrying: false,
    advice: null,
    advised: {},
    looked: {},
    pending: [],
    hintAt: -1,
    shownAt: -1,
    undoNote: null,
    ...known,
  });
  setPosition(positionAt(game.fen0, game.moves));
  askEngine('clear');
  coach.forget();
  doneReading();
  board.isInteractive = true;
  board.setSide(game.userColor);
  board.drawing.erase();
  setDrawMode(false);
  board.setMarks([]);
  board.setPosition(pos, { last: lastMoveOf(pos), isInstant: true, isRebuilt: true });
  startClock(pos.turn);
  syncAway();
  drawScore();
}

/** Lets whoever's turn it is get on with it. */
export function startTurn() {
  if (pos.turn === game.userColor) {
    startYourTurn();
    return;
  }
  game.isBusy = true;
  drawGame();
  playTheirMove();
}

// Your turn

/** The engine looks at the position, and the coach says something about it as soon as that's ready. */
function startYourTurn() {
  const ply = game.moves.length;
  const version = gameVersion;
  const isCurrent = () => version === gameVersion && game.moves.length === ply && !game.over;
  Object.assign(game, { advice: null, isBusy: false, explaining: null, wait: null });
  // After you undo a move, the coach has already looked at the position. It should say the same thing again.
  const line = game.moves.join();
  game.advised[line] ??= askEngine('advise', game.fen0, [...game.moves]);
  game.advised[line].then(analysis => {
    if (isCurrent() && analysis && !analysis.error) receiveAdvice(analysis, isCurrent);
  });
  drawGame();
}

async function receiveAdvice(analysis, isCurrent) {
  const ply = game.moves.length;
  game.evals[ply] = analysis.score;
  drawScore();
  if (!analysis.root) return;
  const theirMove = ply && isTheirs(ply - 1) ? rememberTheirMove(ply - 1, analysis) : null;
  const bait = theirMove && baitCheck(positionAt(game.fen0, game.moves.slice(0, -1)), pos, analysis);
  if (theirMove) theirMove.ready = !bait;
  game.advice = { analysis };
  saveUnfinished();
  if (game.stopped || game.isBusy) return;
  drawCoach();
  if (isYourTurn() && settings.help >= WARN_ME && game.explaining === null) holdWhileYouRead();
  autoShow();
  if (!bait) return;
  // Something looks free to take. Make sure of it before saying so.
  const taken = await askEngine('search', game.fen0, [...game.moves, bait], { timeMs: 500 });
  if (taken?.pv && -taken.score <= analysis.score - 150) theirMove.k = [bait, ...taken.pv.slice(0, 7)];
  theirMove.ready = true;
  if (isCurrent()) drawCoach();
}

/** Keeps what the engine now knows about a move of theirs, as an EngineView. */
function rememberTheirMove(ply, { score, move, pv, threat }) {
  game.opp[ply] = {
    ...game.opp[ply],
    a: score,
    am: move,
    apv: (pv || []).slice(0, 8),
    t: threat ? (threat.pv || []).slice(0, 8) : null,
    ts: threat ? threat.score : null,
  };
  return game.opp[ply];
}

/** You made a move on the board. `isSure` plays it even if it's a blunder. */
export async function playYourMove(uci, { isSure = false } = {}) {
  if (!isYourTurn()) return;
  if (game.isTrying) {
    askAboutMove(uci);
    return;
  }
  stopShowing();
  hideToast();
  const ply = game.moves.length;
  const version = gameVersion;
  const movesBefore = [...game.moves];
  const situation = situationBefore(uci);
  const tries = game.stopped ? game.stopped.tries : 0;
  Object.assign(game, { stopped: null, explaining: null, wait: null, undoNote: null });
  doneReading();
  ['stop', 'start', 'pause', 'wait'].forEach(unhold);
  bankTime();
  const timesBefore = game.clock && [...game.clock.t];
  playMove(uci);
  game.isBusy = true;
  game.isChecking = true;
  game.helped = Math.max(game.helped, settings.help);
  game.pieceLog.push(chess.parseSquare(uci.slice(2, 4)));
  drawGame();
  const status = pos.status();
  const judging = settleMove({ uci, ply, version, movesBefore, situation, status, isSure, tries, timesBefore }).catch(
    error => {
      console.error(error);
      return true; // the game goes on without a verdict
    },
  );
  game.pending.push(judging);
  const counts = await judging;
  if (!counts || version !== gameVersion) return;
  game.isChecking = false;
  if (status.over) {
    endGame(status);
    return;
  }
  // The opponent waits until you've read about a real mistake, unless you were just warned about it.
  if (!isSure && settings.help >= WARN_ME && isWorthReading(game.recs[ply])) {
    game.wait = ply;
    hold('wait');
    closeMoveList();
  }
  drawGame();
  saveUnfinished();
  if (game.wait !== null && settings.help === SHOW_ME && !calm.matches && game.viewing === null) coach.autoplay();
  playTheirMove();
}

const isWorthReading = record =>
  !!record && (['mistake', 'blunder'].includes(record.cls) || (record.cls === 'miss' && record.loss > 10));

/** Judges your move and keeps the verdict. Returns false when the move doesn't count: it was stopped, or the game has already changed. */
async function settleMove(turn) {
  const { uci, ply, version } = turn;
  const verdict = await judgeMove(turn, () => version === gameVersion && game.moves[ply] === uci);
  if (!verdict) return false;
  const { record, warning, after } = verdict;
  if (warning) {
    stopYourMove(warning, record, turn);
    return false;
  }
  game.recs[ply] = record;
  game.evals[ply + 1] = -after.score;
  game.opp[ply + 1] = { s: after.score, m: after.move, pv: (after.pv || []).slice(0, 8) };
  if (game.caught[ply]?.uci === uci) delete game.caught[ply]; // you played it on purpose, so it counts as a real move
  drawScore();
  return true;
}

/** Takes your move back before it counts, and shows you what's wrong with it. */
function stopYourMove(warning, record, { uci, ply, tries, timesBefore }) {
  pos.unmake();
  for (const list of [game.moves, game.sans, game.pieceLog]) list.pop();
  game.isBusy = false;
  game.isChecking = false;
  if (game.clock) {
    stopClock();
    game.clock.t = timesBefore || game.clock.t;
    startClock(game.userColor);
    hold('stop');
  }
  game.caught[ply] ??= record;
  game.stopped = { ...warning, uci, record, ply, tries: tries + 1 };
  board.drawing.restore();
  board.setMarks([]);
  board.setPosition(pos, { last: lastMoveOf(pos) });
  closeMoveList();
  drawGame();
  // You need to see this, so it's acted out whatever the amount of help.
  if (['lose', 'mate'].includes(warning.kind) && !calm.matches) coach.openByItself('next');
  saveUnfinished();
}

export function playAnyway() {
  if (!game.stopped) return;
  replaceDemo();
  playYourMove(game.stopped.uci, { isSure: true });
}

/** You've finished reading about your mistake, so the opponent can move. */
export function carryOn() {
  if (!game || game.wait === null) return;
  stopShowing();
  game.wait = null;
  unhold('wait');
  hideToast();
  drawGame();
  saveUnfinished();
}

/** Plays a move, yours or theirs. */
function playMove(uci) {
  const move = pos.fromUci(uci);
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const side = pos.turn;
  game.sans.push(pos.san(move));
  game.moves.push(uci);
  pos.make(move);
  pressClock(side);
  board.setMarks([]);
  board.setPosition(pos, { last: [from, to] });
  board.drawing.afterMove(from, to, side === game.userColor);
  if (pos.inCheck()) {
    playSound('check');
  } else {
    playSound(chess.isCapture(move) ? 'capture' : 'move');
  }
}

// Their turn

async function playTheirMove() {
  const version = gameVersion;
  const isCurrent = () => version === gameVersion && !game.over;
  const startedAt = now();
  const side = game.userColor ^ 1;
  const inc = game.clock ? game.clock.inc : 0;
  const timeLeft = game.clock && settings.slow ? clockLeft(side) : null;
  const hurry = hurryOf(timeLeft, inc);
  const level = inHurry(opponent(), hurry);
  startClock(side); // checking your move wasn't their thinking time
  const mostTime = game.clock ? Math.max(60, clockLeft(side) / 28 + inc * 0.75) : Infinity;
  const choice = await chooseMove(level, mostTime);
  if (!isCurrent()) return;
  await waitWhileThinking(timeToThink(level, choice), startedAt, isCurrent);
  if (!isCurrent()) return;
  const ply = game.moves.length;
  game.opp[ply] = {
    ...game.opp[ply],
    how: choice.how,
    hurry: hurry > 0.5 ? Math.round(timeLeft / 1000) : 0,
  };
  playMove(choice.uci);
  game.isBusy = false;
  const status = pos.status();
  saveUnfinished();
  if (status.over) {
    endGame(status);
  } else {
    startYourTurn();
  }
}

// Undoing

/** Goes back to your last turn. */
export function undo() {
  if (!canUndo()) return;
  stopShowing();
  outdate();
  const count = movesToUndo();
  const length = game.moves.length - count;
  const note = undoNoteFor(length);
  board.isInteractive = true;
  doneReading();
  ['stop', 'look', 'wait', 'see'].forEach(unhold);
  for (const list of [game.moves, game.sans]) list.splice(-count);
  game.pieceLog.pop();
  forgetAfter(game.recs, length - 1);
  forgetAfter(game.opp, length - 1);
  forgetAfter(game.caught, length);
  forgetAfter(game.evals, length);
  setPosition(positionAt(game.fen0, game.moves));
  Object.assign(game, { isChecking: false, stopped: null, viewing: null, shownAt: -1, undoNote: note });
  if (game.clock) {
    stopClock();
    if (length <= firstPly()) {
      game.clock.t = [game.clock.base, game.clock.base];
      hold('start');
    }
    startClock(game.userColor);
  }
  board.setPosition(pos, { last: lastMoveOf(pos) });
  drawScore();
  startYourTurn();
  saveUnfinished();
}

function undoNoteFor(ply) {
  const record = game.recs[ply];
  const isSlip = record && settings.help >= WARN_ME && SLIPS.includes(record.cls);
  const note = isSlip ? ` ${capitalise(shortNote(game, record))}.` : '';
  return `<b>Undone: ${moveWordsAt(game, { ply, uci: game.moves[ply] })}.</b>${note}`;
}

/** Deletes what was kept by ply for everything after `last`. */
function forgetAfter(byPly, last) {
  for (const ply of Object.keys(byPly)) if (Number(ply) > last) delete byPly[ply];
}

// The end

/** `status` is what pos.status() returns: a result and a reason. */
export async function endGame({ result, reason }) {
  if (game.over) return;
  stopClock();
  stopShowing();
  Object.assign(game, {
    over: true,
    result,
    reason,
    isBusy: false,
    isChecking: false,
    stopped: null,
    viewing: null,
    explaining: null,
    wait: null,
  });
  doneReading();
  board.isInteractive = false;
  board.element.classList.remove('can');
  playSound('end');
  hideToast();
  drawGame();
  const version = gameVersion;
  await Promise.allSettled(game.pending);
  if (version !== gameVersion) return;
  game.report = reportOf(game);
  if (game.practice?.id && game.report.result === 'win') markSolved(game.practice.id);
  if (game.moves.length >= 4) saveFinishedGame(game);
  clearUnfinished();
  drawGame();
}

export function resign() {
  if (!isPlaying()) return;
  replaceDemo();
  outdate();
  endGame({ result: game.userColor === chess.WHITE ? '0-1' : '1-0', reason: 'resigning' });
}
