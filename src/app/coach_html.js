// The coach's answers as HTML. Pieces it mentions become buttons that light up on the board.

import * as chess from '../engine/index.js';
import { escapeHtml, pieceOn, typeName } from '../coach/words.js';
import { AGAIN, dots3, TICK } from './icons.js';
import { pieceSVG } from './look.js';

const PIECE_ON_SQUARE = /\b(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])\b([.,;:!?]*)/g;

function pieceButton(pos, square, side) {
  const who = chess.sideAt(pos, square) === side ? 'you' : 'they';
  return `<button class="pt ${who}" data-sq="${square}" title="Show it on the board">${pieceSVG(pos.board[square])}<span>${pieceOn(pos, square)}</span></button>`;
}

/** Turns every "knight on f3" that is really there into a button. */
export function withPieceButtons(html, pos, side) {
  if (!pos) return html;
  const addButtons = text =>
    text.replace(PIECE_ON_SQUARE, (words, name, squareName, punctuation) => {
      const square = chess.parseSquare(squareName);
      const piece = pos.board[square];
      if (!piece || typeName(chess.typeOf(piece)) !== name) return words;
      const button = pieceButton(pos, square, side);
      return punctuation ? `<span class="nb">${button}${punctuation}</span>` : button; // keeps the full stop on the same line
    });
  const parts = html.split(/(<[^>]+>)/); // the tags stay as they are
  return parts.map(part => (part[0] === '<' ? part : addButtons(part))).join('');
}

/** Everything a tab says. `pos` is the position its words are about. */
export function answerHTML(tab, pos, side) {
  if (tab.ask && !tab.isReady) return `<p>Looking at it ${dots3}</p>`;
  if (tab.walk) return walkHTML(tab, pos, side);
  const text = html => withPieceButtons(html, tab.base || pos, side);
  return [
    tab.html && text(tab.html),
    tab.lead && `<p>${text(tab.lead)}</p>`,
    tab.evidence && evidenceHTML(tab.evidence, tab.base || pos, side),
    tab.after && text(tab.after),
    tab.story && storyHTML(tab.story),
    tab.tail && `<p>${tab.tail}</p>`,
    tab.ways && waysHTML(tab),
    tab.plan && checklistHTML(tab.plan),
  ]
    .filter(Boolean)
    .join('');
}

/** An answer in steps, up to the one you've reached. */
function walkHTML({ walk, step }, pos, side) {
  const steps = walk.slice(0, step + 1).map((shown, i) => {
    const words = withPieceButtons(shown.html, shown.base || pos, side);
    return `<li class="${i === step ? 'on' : ''}"><button data-walk="${i}" title="Show this step">${i + 1}</button><div>${words}</div></li>`;
  });
  return `<ol class="walk">${steps.join('')}</ol>${walk[step].story ? AGAIN : ''}`;
}

function evidenceHTML({ attackers, protectors }, pos, side) {
  const list = squares => squares.map(square => pieceButton(pos, square, side)).join('') || 'Nobody';
  return `<dl class="ev"><div><dt>Attacking it</dt><dd>${list(attackers)}</dd></div><div><dt>Protecting it</dt><dd>${list(protectors)}</dd></div></dl>`;
}

function storyHTML({ steps, result }) {
  const moves = steps.map(
    ({ who, text }, i) =>
      `<button data-step="${i}" class="${who}" title="Show this step"><i>${i + 1}</i>${escapeHtml(text)}.</button> `,
  );
  // The last move already says it's checkmate, so the ending only says who wins.
  const ending = result && result.replace(/^That's checkmate\. (You \w+)\.$/, '$1 the game.');
  return `<p class="story">${moves.join('')}${ending ? `<b>${escapeHtml(ending)}</b> ` : ''}</p>${AGAIN}`;
}

function waysHTML({ ways, trio }) {
  const buttons = ways.map(
    ({ title, sub, best }, i) =>
      `<button data-way="${i}"><b>${title}${best ? '<em>Strongest</em>' : ''}</b><span>${escapeHtml(sub)}</span></button>`,
  );
  return `<div class="ways ${trio ? 'trio' : ''}">${buttons.join('')}</div>`;
}

function checklistHTML({ title, items, done }) {
  const rows = items.map(({ text, note, ok, bad, squares }, i) => {
    const canShow = squares.length ? 'title="Show it on the board"' : 'disabled';
    const detail = note ? ` <small>${escapeHtml(note)}</small>` : '';
    return `<button data-row="${i}" class="${ok ? 'ok' : ''} ${bad ? 'bad' : ''}" ${canShow}><i>${ok ? TICK : ''}</i><span>${escapeHtml(text)}${detail}</span></button>`;
  });
  const count = done === undefined ? '' : `: ${done} of ${items.length} done`;
  return `<p class="cl-h">${title}${count}</p><div class="chk">${rows.join('')}</div>`;
}

/** The box where you type a question, and the button for asking about a move by making it. */
export function askBoxHTML(isTrying) {
  return `<form class="askb"><input name="q" placeholder="${isTrying ? 'Move any piece' : 'Ask me anything'}" aria-label="Ask the coach a question about this position" autocomplete="off" maxlength="160" enterkeyhint="send"><button type="button" class="btn${isTrying ? ' on' : ''}" data-try aria-pressed="${isTrying}" title="Move any piece on the board to ask about it. It doesn't count as your move">${isTrying ? 'Cancel' : 'Try a move'}</button></form>`;
}
