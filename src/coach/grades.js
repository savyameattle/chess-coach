// The names for how good a move was.

export const GRADES = {
  best: { name: 'Best move', a: 'the best move' },
  excellent: { name: 'Very good', a: 'a very good move' },
  good: { name: 'Good', a: 'a good move' },
  book: { name: 'Good opening move', a: 'a standard opening move' },
  inaccuracy: { name: 'Slip', a: 'a slip' },
  miss: { name: 'Miss', a: 'a miss' },
  mistake: { name: 'Mistake', a: 'a mistake' },
  blunder: { name: 'Blunder', a: 'a blunder' },
};

export const GRADE_ORDER = Object.keys(GRADES);

/** Every grade that's worth another look. */
export const SLIPS = ['inaccuracy', 'miss', 'mistake', 'blunder'];

// The flags for something that went wrong on the board, as opposed to a habit like bringing the queen out early.
const COST_YOU = ['hung', 'allowedMate', 'allowedTactic', 'deep'];

/**
 * A slip, a mistake or a blunder made your position worse. A miss didn't: there was something to win, and you played
 * something else.
 */
export function isMiss(record) {
  if (!['inaccuracy', 'mistake', 'blunder'].includes(record.cls)) return false;
  if (record.flags.some(flag => COST_YOU.includes(flag)) || record.matRef <= -1) return false;
  if (record.catB === 'recapture') return false; // not taking back leaves you a piece down, so that one did cost you
  const missedMaterial = record.flags.includes('missedTactic') || record.flags.includes('missedWin');
  return record.back || record.flags.includes('missedMate') || (record.matBest >= 2 && missedMaterial);
}

/** Finishes the sentence "Knight to f3 was …". */
export function verdict(record) {
  if (record.only) return 'your only legal move';
  if (record.found && record.cls === 'best') return 'even better than the move I had in mind';
  if (record.equal && record.cls === 'excellent') return 'just as good as the best move';
  return GRADES[record.cls].a;
}
