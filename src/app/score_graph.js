// The graph under a reviewed game: who was ahead after each move.

import { clamp, winChance } from '../coach/score.js';
import { oneDecimal } from './browser.js';
import { scoreAfter } from './score_bar.js';

const HEIGHT = 72;
const MARGIN = 3;

/**
 * @param {SVGElement} svg
 * @param {Game} game
 * @param {number} shownPly The move that's on the board.
 * @param {function(number)} onPick Called with the ply you press.
 */
export function drawScoreGraph(svg, game, shownPly, onPick) {
  const width = svg.clientWidth || 500;
  const middle = HEIGHT / 2;
  const scores = Array.from({ length: game.moves.length + 1 }, (_, i) => scoreAfter(game.evals, i));
  const steps = Math.max(game.moves.length, 1);
  const points = scores.map((score, i) => {
    const y = HEIGHT - MARGIN - (winChance(score) / 100) * (HEIGHT - 2 * MARGIN);
    return `${oneDecimal((i / steps) * width)} ${oneDecimal(y)}`;
  });
  const area = `M${points.join('L')}L${width} ${middle}L0 ${middle}z`;
  const cursor = clamp(((shownPly + 1) / steps) * width, 1, width - 1);
  // The same shape twice, once cut off at each side of the middle, so each half can have its own colour.
  const half = (name, y, colour, opacity) =>
    `<clipPath id="${name}${game.id}"><rect y="${y}" width="${width}" height="${middle}"/></clipPath><path d="${area}" clip-path="url(#${name}${game.id})" style="fill:var(${colour})" opacity="${opacity}"/>`;
  svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`);
  svg.innerHTML = [
    half('ahead', 0, '--you', 0.85),
    half('behind', middle, '--they', 0.8),
    `<path d="M0 ${middle}H${width}" style="stroke:var(--line2)"/>`,
    `<path d="M${cursor} 0V${HEIGHT}" style="stroke:var(--ink)" stroke-width="2"/>`,
  ].join('');
  svg.onclick = event => {
    const box = svg.getBoundingClientRect();
    onPick(Math.round(((event.clientX - box.left) / box.width) * steps) - 1);
  };
}
