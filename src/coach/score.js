// Turning the engine's scores into chances, marks and plain words.
// A score is in hundredths of a pawn, from the player's point of view.

import * as chess from '../engine/index.js';

/** How long the engine looks at a move, in ms. The same before and after you play it, so the coach stays with what it said. */
export const ANALYSIS_MS = 650;

/** A forced checkmate up to this many moves away is short enough to show on the board. */
export const MATE_SOON = 4;

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

const isMateScore = score => Math.abs(score) > chess.MATE - 1000;

/** In how many moves the score says it's checkmate: above 0 for you, below 0 for them, 0 for no checkmate. */
export const mateIn = score =>
  isMateScore(score) ? Math.sign(score) * Math.ceil((chess.MATE - Math.abs(score)) / 2) : 0;

/** Your chance of winning, 0 to 100, with the formula Lichess publishes. */
export function winChance(score) {
  if (isMateScore(score)) return score > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score)) - 1);
}

/** Who's better, in words. */
export function standing(score) {
  const mate = mateIn(score);
  if (mate) return mate > 0 ? 'you can force checkmate' : 'they can force checkmate';
  const chance = winChance(score);
  if (chance >= 90) return "you're winning";
  if (chance >= 70) return "you're clearly better";
  if (chance >= 58) return "you're a bit better";
  if (chance > 42) return 'about even';
  if (chance > 30) return "you're a bit worse";
  if (chance > 10) return "you're clearly worse";
  return "you're losing";
}

/** What `standing` says, as a sentence without a capital: "it's about even". */
export const itIs = text => text.replace(/^about/, "it's about");
