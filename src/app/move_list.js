// The list of moves in a game.

import * as chess from '../engine/index.js';
import { SLIPS } from '../coach/grades.js';
import { escapeHtml } from '../coach/words.js';
import { badgeHTML } from './badges.js';

/** `shownPly` is the move on the board. `showSlips` puts a mark beside the moves that cost you something. */
export function movesHTML(game, shownPly, showSlips) {
  if (!game.sans.length) return '<span class="muted" style="grid-column:1/-1">No moves yet.</span>';
  const cell = ply => {
    if (ply >= game.sans.length) return '<span></span>';
    const record = game.recs[ply];
    const badge = record && showSlips && SLIPS.includes(record.cls) ? badgeHTML(record.cls) : '';
    return `<button data-ply="${ply}" class="${ply === shownPly ? 'cur' : ''}">${escapeHtml(game.sans[ply])}${badge}</button>`;
  };
  const { turn, full } = new chess.Position(game.fen0);
  const rows = [];
  if (turn !== chess.WHITE) rows.push(['<span class="muted">…</span>', cell(0)]); // Black moved first
  for (let ply = rows.length; ply < game.sans.length; ply += 2) rows.push([cell(ply), cell(ply + 1)]);
  return rows.map((cells, i) => `<span class="n">${full + i}</span>${cells.join('')}`).join('');
}

/** Scrolls the list just enough to show the current move. */
export function keepInView(list) {
  const current = list.querySelector('.cur');
  if (!current) return;
  const top = current.offsetTop - list.offsetTop;
  const isAbove = top < list.scrollTop;
  const isBelow = top + current.offsetHeight > list.scrollTop + list.clientHeight;
  if (isAbove || isBelow) list.scrollTop = top - list.clientHeight / 2;
}
