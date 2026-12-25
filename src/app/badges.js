// The small round marks that say how good a move was.

import { GRADES } from '../coach/grades.js';

const CHECK_MARK = '<svg viewBox="0 0 12 12"><path d="M2.800 6.400l2.200 2.200 4.300-4.800"/></svg>';
const RING = '<svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="3"/></svg>';

const FINE = { style: 'ok', mark: CHECK_MARK };
const BADGES = {
  best: { style: 'top', mark: CHECK_MARK },
  inaccuracy: { style: 'slip', mark: '?!' },
  miss: { style: 'miss', mark: RING },
  mistake: { style: 'bad1', mark: '?' },
  blunder: { style: 'bad2', mark: '??' },
};

const badgeOf = grade => BADGES[grade] || FINE;

/** A badge in a line of text. */
export function badgeHTML(grade) {
  const { style, mark } = badgeOf(grade);
  return `<span class="bdg in ${style}" title="${GRADES[grade].name}">${mark}</span>`;
}

/** A badge on the board. `x` and `y` are where its middle goes, in percent. */
export function boardBadgeHTML(grade, x, y) {
  const { style, mark } = badgeOf(grade);
  return `<span class="bdg ${style}" style="left:${x}%;top:${y}%">${mark}</span>`;
}
