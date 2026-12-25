// What the coach says when the game is over: how it ended, how you played, and what to look at again.

import * as chess from '../engine/index.js';
import { allRecords } from '../coach/report.js';
import { whyMated } from '../coach/their_move.js';
import { oneOrMany, paragraphs } from '../coach/words.js';
import { opponent } from './current_game.js';
import { costliestMovesHTML, howYouPlayed } from './game_words.js';
import { goalWithId } from './goal.js';
import { dots3 } from './icons.js';
import { WARN_ME } from './settings.js';
import { game, pos } from './state.js';

const HOW_IT_WAS_DRAWN = {
  'insufficient material': 'Neither side has enough pieces left to checkmate.',
  'threefold repetition': 'The same position came up three times.',
  'fifty-move rule': 'Nobody took anything or moved a pawn for 50 moves.',
};

const YOU_REPEATED =
  'You were far ahead. Use a new plan instead of repeating moves: bring your king closer, or push a pawn.';
const DRAW_ADVICE = {
  stalemate: 'You were far ahead. Before a quiet move, check that their king still has somewhere to go.',
  'threefold repetition': YOU_REPEATED,
  'fifty-move rule': YOU_REPEATED,
};

/** @return {Message} */
export function resultMessage() {
  const outcome = outcomeForYou();
  const summary = { key: 'sum', title: 'How it went', html: summaryHTML(outcome) };
  return {
    tone: outcome === 'win' ? 'good' : 'calm',
    title: resultTitle(outcome),
    pos,
    tabs: [summary, checkmateTab()].filter(Boolean),
    buttons: game.report ? nextSteps(outcome) : [],
  };
}

function outcomeForYou() {
  if (game.result === '1/2-1/2') return 'draw';
  return (game.result === '1-0') === (game.userColor === chess.WHITE) ? 'win' : 'loss';
}

function resultTitle(outcome) {
  const { reason } = game;
  if (reason === 'resigning') return 'You resigned';
  if (outcome === 'draw') return reason === 'stalemate' ? 'A draw by stalemate' : 'A draw';
  const start = outcome === 'win' ? 'You won' : 'You lost';
  if (reason !== 'time') return `${start} by ${reason}`;
  return `${start} because ${outcome === 'win' ? 'their' : 'your'} time ran out`;
}

function summaryHTML(outcome) {
  const { report } = game;
  if (!report) return `<p>Looking back over the game ${dots3}</p>`;
  const drawn = outcome === 'draw' ? drawHTML() : '';
  if (report.moveCount < 5) {
    return drawn || "<p>That was too short to learn much from. Play a longer one and I'll have more to say.</p>";
  }
  const moments = costliestMovesHTML(game);
  return [
    drawn,
    `<p>${howYouPlayed(report)}.${stoppedWords(report.stoppedCount)} ${moments ? '' : 'Nothing cost you much. Well played.'}</p>`,
    outcome === 'win' ? helpedHTML() : '',
    goalHTML(),
    moments && `<h3>Moves worth another look</h3><div class="moments">${moments}</div>`,
  ].join('');
}

function stoppedWords(count) {
  if (!count) return '';
  return ` I stopped you ${count === 1 ? 'once' : `${count} times`} before a costly move.`;
}

function drawHTML() {
  const { reason, userColor } = game;
  const lead = chess.material(pos, userColor) - chess.material(pos, userColor ^ 1);
  let how = HOW_IT_WAS_DRAWN[reason] || '';
  if (reason === 'stalemate') {
    how =
      pos.turn === userColor
        ? "You have no legal move, but you're not in check, so nobody wins."
        : "They have no legal move, but they aren't in check, so nobody wins.";
  }
  const advice = lead >= 3 && DRAW_ADVICE[reason] ? ` ${DRAW_ADVICE[reason]}` : '';
  return paragraphs(how + advice);
}

/** A win with the coach's help says less about your own strength. */
function helpedHTML() {
  if (game.helped <= WARN_ME || game.practice) return '';
  return `<p>You had the coach's help. To see how you do alone, play ${opponent().name} again with the coach set to Just play.</p>`;
}

function goalHTML() {
  const habit = game.goal && goalWithId(game.goal);
  if (!habit) return '';
  const count = allRecords(game).filter(habit.matches).length;
  return `<p><b>Your goal was to ${habit.goal}.</b> ${count || 'No'} ${oneOrMany(count, 'slip', 'slips')} like that this game.</p>`;
}

function checkmateTab() {
  if (game.reason !== 'checkmate') return null;
  const mate = whyMated(pos);
  if (!mate) return null;
  const isYours = pos.turn === game.userColor; // your king is the one that's caught
  return {
    key: 'end',
    title: "Why it's checkmate",
    html: paragraphs(isYours ? mate.text('your', 'their') : mate.text('their', 'your')),
    lines: mate.by.map(square => ({ from: square, to: mate.king, who: isYours ? 'they' : 'you' })),
    marks: [],
  };
}

function nextSteps(outcome) {
  const isWon = outcome === 'win';
  const again = { act: 'redo', label: 'Try it again', isMain: !isWon };
  const learn = { act: 'learn', label: 'Back to Learn', isMain: isWon };
  const review = { act: 'review', label: 'Go through the game' };
  let steps = [{ act: 'again', label: 'New game', isMain: true }];
  if (game.practice) steps = isWon ? [learn, again] : [again, learn];
  return game.moves.length >= 4 ? [...steps, review] : steps;
}
