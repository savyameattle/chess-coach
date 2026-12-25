// The lines under the coach's answer: your last move and how good it was, their answer and what it's for. They stay until your next
// move, and each one is a button that tells you more.

import { SLIPS, verdict } from '../coach/grades.js';
import { positionAt } from '../coach/lines.js';
import { shortNote } from '../coach/notes.js';
import { readTheirMove } from '../coach/their_move.js';
import { capitalise, escapeHtml, movedWords, moveWords, TACTIC_NAMES } from '../coach/words.js';
import { badgeHTML } from './badges.js';
import { ABOUT_PRACTICE, firstPly, isTheirs, isYourTurn, opponent } from './current_game.js';
import { moveWordsAt } from './game_words.js';
import { goalWithId } from './goal.js';
import { dots3, I } from './icons.js';
import { settings, WARN_ME } from './settings.js';
import { game } from './state.js';

/** Empty while the coach is talking about something else. */
export function lastMovesHTML() {
  if (!game || game.over || game.viewing !== null || game.explaining !== null || game.stopped || game.wait !== null) {
    return '';
  }
  // Without this, the lines would jump when the advice arrives.
  if (isYourTurn() && settings.help >= WARN_ME && !game.advice) return '';
  const rows = [goalRow(), undoRow(), yourMoveRow(), theirMoveRow()].join('');
  return rows && `<div class="rows">${rows}</div>`;
}

/** `ply` is the move it explains when you press it. Without one it isn't a button. */
function moveRowHTML(icon, html, ply) {
  if (ply === undefined) return `<p class="rw">${icon}<span>${html}</span></p>`;
  return `<button class="rw" data-see="${ply}" title="Tell me more">${icon}<span>${html}</span>${I.next}</button>`;
}

const discHTML = side => `<i class="disc ${side ? 'b' : ''}"></i>`;

/** What this game is about. In a normal game it's only there until your first move. */
function goalRow() {
  const { practice, goal, userColor } = game;
  const isFresh = game.moves.length <= firstPly();
  if (practice) {
    if (isFresh) return moveRowHTML(I.goal, escapeHtml(practice.blurb));
    return moveRowHTML(I.goal, `<b>Your goal:</b> ${escapeHtml(practice.goal || practice.title)}`, ABOUT_PRACTICE);
  }
  if (!isFresh) return '';
  const colour = userColor ? 'Black' : 'White';
  const clock = game.clock ? ' Your clock starts after your first move.' : '';
  const hello = moveRowHTML(I.info, `You're <b>${colour}</b> against ${opponent().name}.${clock}`);
  return goal ? hello + moveRowHTML(I.goal, `<b>Your goal this game:</b> ${goalWithId(goal).goal}.`) : hello;
}

const undoRow = () => (game.undoNote ? moveRowHTML(I.undo, game.undoNote) : '');

function yourMoveRow() {
  const ply = yourLastPly();
  if (ply < 0) return '';
  if (game.isChecking) {
    if (settings.help < WARN_ME) return '';
    return moveRowHTML(dots3, `<b>${capitalise(moveWordsAt(game, { ply, uci: game.moves[ply] }))}.</b> Looking at it.`);
  }
  const record = game.recs[ply];
  if (!record || settings.help < WARN_ME) return '';
  if (settings.help === WARN_ME && !SLIPS.includes(record.cls)) {
    const words = capitalise(moveWordsAt(game, record));
    return moveRowHTML(discHTML(game.userColor), `<b>${words}.</b> No problem there.`, ply);
  }
  return moveRowHTML(badgeHTML(record.cls), verdictHTML(record), ply);
}

function theirMoveRow() {
  const ply = game.moves.length - 1;
  if (ply < 0 || !isTheirs(ply)) return '';
  const known = game.opp[ply];
  const canExplain = settings.think && settings.help >= WARN_ME && known?.ready;
  const reading = canExplain ? readTheirMove(game, ply, known) : null;
  const before = positionAt(game.fen0, game.moves.slice(0, ply));
  const words = movedWords(opponent().name, before, game.moves[ply]);
  return moveRowHTML(
    discHTML(game.userColor ^ 1),
    `<b>${words}.</b>${reading ? ` ${escapeHtml(reading.short)}` : ''}`,
    ply,
  );
}

/** The ply of your last move, or -1. */
function yourLastPly() {
  const last = game.moves.length - 1;
  if (last < 0) return -1;
  return isTheirs(last) ? last - 1 : last;
}

/** "Knight to f3 was good: it brings out a piece." */
function verdictHTML(record) {
  const pos = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const why = reasonFor(record);
  return `<b>${moveWords(pos, pos.fromUci(record.uci))}</b> was ${verdict(record)}${why ? `: ${escapeHtml(why)}` : ''}.`;
}

/** Why it was good or bad, in a few words. */
function reasonFor(record) {
  if (SLIPS.includes(record.cls)) return shortNote(game, record);
  if (record.whyU) return record.whyU.split(', and ')[0];
  if (record.cls === 'book') return '';
  const [trick] = record.mU || [];
  if (trick && TACTIC_NAMES[trick.type]) return `it's ${TACTIC_NAMES[trick.type]}`;
  return record.looseNow ? '' : 'nothing of yours can be taken for free';
}
