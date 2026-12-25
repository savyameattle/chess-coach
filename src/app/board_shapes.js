// The arrows and labels on the board. Both are worked out in squares from the top left corner of the board, as [x, y].

import { clamp } from '../coach/score.js';
import { escapeHtml } from '../coach/words.js';

const MIDDLE = 50; // the middle of a square, in a drawing where each one is 100 wide

/** An arrow between the middles of two squares. A soft one is thinner, for something that only supports what's going on. */
export function arrowSVG([fromX, fromY], [toX, toY], className, isSoft = false) {
  const [x1, y1] = [fromX * 100 + MIDDLE, fromY * 100 + MIDDLE];
  const [x2, y2] = [toX * 100 + MIDDLE, toY * 100 + MIDDLE];
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
  // The head is a triangle that ends just short of the middle, so the piece there stays visible.
  const headWidth = isSoft ? 11 : 15;
  const headStart = isSoft ? 44 : 50;
  const headEnd = isSoft ? 24 : 22;
  const lineStart = length < 110 ? 14 : 34;
  const [baseX, baseY] = [x2 - dx * headStart, y2 - dy * headStart];
  const tip = `${x2 - dx * headEnd} ${y2 - dy * headEnd}`;
  const left = `${baseX - dy * headWidth} ${baseY + dx * headWidth}`;
  const right = `${baseX + dy * headWidth} ${baseY - dx * headWidth}`;
  const line = `M${x1 + dx * lineStart} ${y1 + dy * lineStart}L${baseX + dx * 3} ${baseY + dy * 3}`;
  return `<g class="tr ${className}${isSoft ? ' soft' : ''}"><path d="${line}" class="ln" pathLength="100"/><path d="M${tip}L${left}L${right}z" class="hd"/></g>`;
}

/**
 * A few words beside a square: next to it, under it or over it, wherever they cover the fewest pieces and stay off the arrow.
 *
 * @param {Object} label
 * @param {string} label.text
 * @param {string} label.who 'you' or 'they', which decides the colour.
 * @param {number=} label.number The step it belongs to, when moves are being acted out.
 * @param {Array<number>} label.square
 * @param {Array<number>} label.arrowFrom Where the arrow to this square starts.
 * @param {Array<Array<number>>} label.pieces The squares with a piece on them.
 * @param {number} boardWidth In pixels.
 */
export function labelHTML({ text, who, number, square, arrowFrom, pieces }, boardWidth) {
  const inSquares = pixels => (pixels * 8) / boardWidth;
  const fontSize = clamp(boardWidth * 0.027, 13, 16);
  const width = Math.min(5.6, inSquares(text.length * fontSize * 0.44 + (number ? 16 : 0) + 22));
  const height = inSquares(fontSize * 1.25 + 10);
  const [x, y] = square;
  const cost = place => overlap(place, width, height, pieces) + arrowHidden(place, width, height, arrowFrom, square);
  let best = [clamp(x, 0, 8 - width), clamp(y + 1, 0, 8 - height)];
  let lowest = Infinity;
  placesFor(square, width, height).forEach((place, i) => {
    const total = cost(place) + i * 0.004; // the first ones look best, so they win a tie
    if (total >= lowest) return;
    lowest = total;
    best = place;
  });
  const [left, top] = best;
  // On the left of its square, it's held by its right side, so it stays close whatever the font makes of the width.
  const side = left + width <= x ? `right:${(8 - left - width) * 12.5}%` : `left:${left * 12.5}%`;
  return `<div class="bb ${who}" style="${side};top:${top * 12.5}%">${number ? `<i>${number}</i>` : ''}<span>${escapeHtml(text)}</span></div>`;
}

/** Everywhere the label could go without leaving the board. */
function placesFor([x, y], width, height) {
  const middle = y + 0.5 - height / 2;
  const below = y + 1.03;
  const above = y - 0.03 - height;
  const lefts = [x + 0.5 - width / 2, x, x + 1 - width].map(left => clamp(left, 0.04, 7.96 - width));
  return [
    [x + 1.06, middle],
    [x - 0.06 - width, middle],
    ...lefts.map(left => [left, below]),
    ...lefts.map(left => [left, above]),
  ].filter(([left, top]) => left >= 0 && left + width <= 8 && top >= 0 && top + height <= 8);
}

/** How much of the pieces it covers. */
function overlap([left, top], width, height, pieces) {
  const shared = (a, sizeA, b, sizeB) => Math.max(0, Math.min(a + sizeA, b + sizeB) - Math.max(a, b));
  let total = 0;
  for (const [x, y] of pieces) total += shared(left, width, x + 0.15, 0.7) * shared(top, height, y + 0.08, 0.84);
  return total;
}

/** How much of the arrow it covers, measured at 23 points along it. */
function arrowHidden([left, top], width, height, [fromX, fromY], [toX, toY]) {
  let hidden = 0;
  for (let i = 1; i < 24; i++) {
    const x = fromX + 0.5 + ((toX - fromX) * i) / 24;
    const y = fromY + 0.5 + ((toY - fromY) * i) / 24;
    const isCovered = x > left - 0.15 && x < left + width + 0.15 && y > top - 0.15 && y < top + height + 0.15;
    if (isCovered) hidden += 0.12;
  }
  return hidden;
}
