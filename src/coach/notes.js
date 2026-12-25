// Short notes: one reason, in a few words, for a move of yours or theirs.

import * as chess from '../engine/index.js';
import { facts } from './facts.js';
import { SLIPS } from './grades.js';
import { positionAfter, positionAt } from './lines.js';
import { realAttackers, valueAt } from './position.js';
import { badStory, goodStory, lossStory } from './stories.js';
import { moveWords, pieceOn, swapSides, TACTIC_NAMES } from './words.js';

/** Facts that are true but don't explain why the opponent played a move. */
const MINOR_FACTS = ['uncover', 'clear', 'link', 'king', 'active'];

/** What the opponent's move does, in at most two phrases, in the same words the coach uses for yours. */
export function theirNote(pos, move, isYours) {
  const found = facts(pos, move).filter(fact => !MINOR_FACTS.includes(fact.kind));
  // They take something and lose more for it: "because it attacks your pawn" isn't why.
  const explainsCapture = found.some(fact => ['mate', 'win', 'trade', 'back'].includes(fact.kind));
  if (chess.isCapture(move) && !explainsCapture) return [];
  return found.slice(0, 2).map(fact => (isYours ? fact.text : swapSides(fact.text)));
}

/** A move with nothing good to say about it still attacks or protects something. Says what, from the mover's side. */
export function plainNote(pos, move) {
  const to = chess.moveTo(move);
  const side = pos.turn;
  const after = positionAfter(pos, [pos.uci(move)]);
  const seenBefore = chess.attacksFrom(pos, chess.moveFrom(move));
  const seen = chess
    .attacksFrom(after, to)
    .filter(square => after.board[square] && !seenBefore.includes(square))
    .filter(square => chess.typeAt(after, square) !== chess.KING)
    .sort((a, b) => valueAt(after, b) - valueAt(after, a));
  const attacked = seen.find(square => chess.sideAt(after, square) !== side);
  const helped = seen.find(
    square => chess.sideAt(after, square) === side && realAttackers(after, square, side ^ 1).length,
  );
  const canBeTaken = chess.threatOn(after, to) >= 100 ? ', but it can be taken there' : '';
  if (attacked !== undefined) return `it attacks their ${pieceOn(after, attacked)}${canBeTaken}`;
  if (helped !== undefined) return `it protects your ${pieceOn(after, helped)}${canBeTaken}`;
  return '';
}

/** One short reason for a move of yours, for the line above the message and for lists. */
export function shortNote(game, record) {
  if (SLIPS.includes(record.cls)) return slipNote(game, record);
  if (record.whyU) {
    const why = record.cls === 'book' ? record.whyU : record.whyU.split(', and ')[0];
    return why.replace(/^it /, '');
  }
  if (record.cls === 'book') return 'a well-known way to start';
  return record.userIdea ? `you ${record.userIdea}` : 'nothing of yours can be taken for free';
}

function slipNote(game, record) {
  const { flags, hang } = record;
  if (flags.includes('allowedMate')) return 'it let them checkmate you';
  if (flags.includes('hung')) {
    const square = chess.squareName(hang.sq);
    if (hang.already) return `your ${hang.name} on ${square} was under attack and still is`;
    if (hang.moved) return `your ${hang.name} could be taken on ${square}`;
    return `it left your ${hang.name} on ${square} without enough protection`;
  }
  if (flags.includes('missedMate')) return 'you had a checkmate';
  if (flags.includes('allowedTactic')) return `it walked into ${TACTIC_NAMES[record.mR[0].type]}`;
  // What it cost comes before what you could have had.
  if (record.matRef <= -2 && record.cls !== 'miss') return lossNote(game, record);
  if (flags.includes('missedTactic') && record.mB[0]) {
    const { type } = record.mB[0];
    return type === 'wins' ? 'you could have taken a piece for free' : `you missed ${TACTIC_NAMES[type]}`;
  }
  if (flags.includes('missedWin')) return missedWinNote(game, record);
  if (record.cls === 'miss') {
    return `you could have punished their last move with ${wordsFor(game, record, record.best)}`;
  }
  return (record.matRef <= -1 && smallLossNote(game, record)) || betterIdeaNote(game, record);
}

/** "You lose a knight for nothing after trading pawns." becomes "you lose a knight after trading pawns". */
const resultAsReason = result =>
  result
    .replace(/^(You|They)/, word => word.toLowerCase())
    .replace(/( for nothing)?( after trading [\w ,]+)?\.$/, '$2');

function lossNote(game, record) {
  let loss = badStory(game, record);
  if (!loss || !loss.result || loss.net >= 0) {
    const after = positionAt(game.fen0, [...game.moves.slice(0, record.ply), record.uci]);
    loss = lossStory(after, record.refU || [], after.turn ^ 1);
  }
  if (loss && loss.mate) return 'it lets them checkmate you';
  if (loss && loss.result && loss.net < 0) {
    return resultAsReason(loss.result) + (loss.steps.length > 2 ? ' a few moves later' : '');
  }
  return `it costs you about ${-record.matRef} points of pieces over the next few moves`;
}

function smallLossNote(game, record) {
  const loss = badStory(game, record);
  if (loss && loss.result && loss.lost.some(type => type > chess.PAWN)) return resultAsReason(loss.result);
  return !loss || (loss.result && loss.lost.length === 1) ? 'it gives away a pawn' : '';
}

function missedWinNote(game, record) {
  const best = wordsFor(game, record, record.best);
  if (record.catB === 'recapture') {
    return record.to === record.bestTo
      ? `it was better to take back with ${best.replace(/^(\w+) takes .*$/, 'your $1')}`
      : "you didn't take back";
  }
  const win = goodStory(game, record);
  return win && /^You win/.test(win.result)
    ? `you could have won${win.result.slice('You win'.length, -1)}`
    : `there were pieces to win, starting with ${best}`;
}

function betterIdeaNote(game, record) {
  const { bestIdea } = record;
  const best = wordsFor(game, record, record.best);
  if (/^make a quiet/.test(bestIdea)) return `${best} was more useful`;
  if (/^trade (pieces|pawns)$/.test(bestIdea)) return `it was more useful to ${bestIdea} with ${best}`;
  const idea = bestIdea
    .replace(/^take back: their (.+?) had just captured.*$/, 'take back their $1')
    .replace(/^win (?:material|something): (their .+?) (?:wasn't defended enough|could be taken)$/, 'take $1');
  return `it was more useful to ${idea}`;
}

/** Their answer to your move: "knight takes pawn on e5". */
export function replyWords(game, record) {
  const pos = positionAt(game.fen0, [...game.moves.slice(0, record.ply), record.uci]);
  return moveWords(pos, pos.fromUci(record.ref)).toLowerCase();
}

/** A move that could be played instead of the one in `record`, in words. */
export function wordsFor(game, record, uci) {
  const pos = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const move = pos.fromUci(uci);
  return move ? moveWords(pos, move).toLowerCase() : record.bestSan;
}
