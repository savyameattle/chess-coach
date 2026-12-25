// What the pages share: the game being played, the board and coach showing it, and which page is open.
// Any file can read these. They only change through the functions here, so it's easy to find out who changes what.

/**
 * @typedef {Object} Game The game being played. Finished games are saved in the same shape, without the fields under "On the screen".
 * @property {string} id
 * @property {number} date
 * @property {string} fen0 The position it started from.
 * @property {Array<string>} moves Every move so far, as "e2e4".
 * @property {Array<string>} sans The same moves the way chess players write them: "Nf3".
 * @property {number} userColor
 * @property {number} level The opponent: see LEVELS.
 * @property {boolean} over
 * @property {?string} result '1-0', '0-1' or '1/2-1/2'.
 * @property {string} reason How it ended.
 * @property {Object} recs What the coach thought of each of your moves, by ply. A ply is a move's place in `moves`.
 * @property {Object} caught The blunders the coach stopped, by ply.
 * @property {Object} evals The score after so many moves, from your side.
 * @property {Object} opp What the engine knew about each of the opponent's moves, by ply.
 * @property {?Object} practice The exercise you're playing, if this isn't a normal game: `{id, title, blurb, goal}`.
 * @property {?string} goal The habit you're working on: see goal.js.
 * @property {?number} wait The ply of a mistake of yours. The opponent waits until you've read about it.
 * @property {number=} helped The most help you've had from the coach.
 * @property {Array<number>} pieceLog Where each of your moves landed.
 * @property {?Clock} clock
 *
 * On the screen:
 * @property {?number} viewing The ply you've gone back to look at. null: the game as it is now, -1: the starting position.
 * @property {?number} explaining The ply the coach is explaining while the board stays where it is, or ABOUT_PRACTICE.
 * @property {?Object} stopped The blunder that was just stopped: a stopMessage with `uci`, `record`, `ply` and `tries`.
 * @property {boolean} isChecking The engine is still judging the move you just made.
 * @property {boolean} isBusy It isn't your turn.
 * @property {boolean} isTrying Your next move on the board is a question and doesn't count.
 * @property {?Object} advice What the engine says about this turn, as `analysis`, and the questions made from it: see coach_answers.js.
 * @property {Object} advised What the engine said about each of your turns so far, as promises, by the moves that led there.
 * @property {Object} looked The same for the positions you asked about.
 * @property {Array<Promise>} pending Moves that are still being judged.
 * @property {number} hintAt The number of moves when you last asked for a hint.
 * @property {number} shownAt The number of moves when the coach last acted something out by itself.
 * @property {?string} undoNote What you took back, for the coach to repeat.
 */

export let game = null;
export let pos = null; // its position now
export let gameVersion = 0; // goes up when a game starts, ends or is taken back, so an answer that arrives late can tell it's out of date
export let board = null;
export let coach = null;
export let view = 'start'; // the page you're on
export let reviewed = null; // the finished game being reviewed
export let reviewPly = -1; // the move you're looking at in it

export const setGame = newGame => (game = newGame);
export const setPosition = position => (pos = position);
export const outdate = () => gameVersion++;
export const setBoard = newBoard => (board = newBoard);
export const setCoach = newCoach => (coach = newCoach);
export const setView = name => (view = name);
export const setReviewed = finishedGame => (reviewed = finishedGame);
export const setReviewPly = ply => (reviewPly = ply);
