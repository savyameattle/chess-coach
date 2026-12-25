// How long the opponent thinks before a move, and how much worse they play in a hurry.

import { clamp } from '../coach/score.js';

/** How short of time someone is: 0 is plenty, 1 is nearly none. What each move adds counts too, because it comes back every move. */
export const hurryOf = (left, inc = 0) => (left === null ? 0 : clamp((45000 - left - 12 * inc) / 40000, 0, 1));

/** The same opponent, looking less far and slipping more often because they're in a hurry. */
export function inHurry(level, hurry) {
  if (hurry <= 0) return level;
  const isShallow = level.mode === 'pick';
  return {
    ...level,
    careless: (level.careless || 0) + 0.07 * hurry,
    spread: (level.spread || 30) * (1 + hurry),
    depth: isShallow && hurry > 0.6 ? Math.max(1, level.depth - 1) : level.depth,
    snap: isShallow ? 0 : 0.4 * hurry,
  };
}

/**
 * How long the opponent thinks, in ms. The start is what they have left, shared over the moves probably still to come. Then three
 * things change it: how hard the move is, who they are (`pace`) and chance (`vary`).
 *
 * @param {Object} turn
 * @param {Object} turn.level
 * @param {?number} turn.left What's left on their clock. null without one: there's nothing to spend, so they answer at once.
 * @param {number} turn.inc What each move adds to it.
 * @param {number} turn.movesPlayed How many moves each side has made.
 * @param {number} turn.choices How many legal moves there are.
 * @param {boolean=} turn.isKnown It's a well-known opening move.
 * @param {boolean=} turn.isTakingBack
 * @param {boolean=} turn.isInCheck
 * @param {?number=} turn.lead How far the best move is ahead of the next one. 100 is a pawn.
 */
export function thinkingTime(turn) {
  const { level, left, inc, movesPlayed } = turn;
  if (left === null) return 0;
  if (movesPlayed < 1) return 900 + Math.random() * 1800;
  const share = left / Math.max(16, 38 - movesPlayed) + inc * 0.75;
  const difficulty = difficultyOf(turn);
  let time = share * level.pace * difficulty * unevenness(level.vary);
  // Now and then they think for long, or have a move ready.
  const luck = Math.random();
  if (luck < 0.05 && difficulty > 0.5) {
    time *= 2.2;
  } else if (luck > 0.93) {
    time *= 0.35;
  }
  if (left < 20000) return clamp(time * 0.8, Math.min(250, left * 0.05), left * 0.07); // never all of what little is left
  return clamp(time, 700, Math.min(90000, left * 0.12));
}

/** 1 is a normal move. Easy ones are below it, hard ones above. */
function difficultyOf({ movesPlayed, choices, isKnown, isTakingBack, isInCheck, lead }) {
  if (choices === 1) return 0.15;
  let difficulty = 1;
  if (isKnown) {
    difficulty = 0.3;
  } else if (movesPlayed < 6) {
    difficulty = 0.55;
  } else if (movesPlayed < 28) {
    difficulty = 1.3; // the middle of a game is where there's most to work out
  }
  if (isTakingBack) return difficulty * 0.4;
  if (isInCheck || choices < 6) return difficulty * 0.65;
  if (lead > 250) return difficulty * 0.6;
  return typeof lead === 'number' && lead < 25 ? difficulty * 1.25 : difficulty;
}

/** A random number that averages out to 1. The more someone varies, the further it strays (a log-normal distribution). */
function unevenness(vary) {
  const normal = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
  return Math.exp(vary * normal - vary ** 2 / 2);
}
