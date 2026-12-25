// What the coach says about a move that was just played: theirs, or yours.

import * as chess from '../engine/index.js';
import { betterMoveTab } from './blunders.js';
import { explain } from './explain.js';
import { targetsOf } from './facts.js';
import { SLIPS, verdict } from './grades.js';
import { positionAfter, positionAt, recentPositions } from './lines.js';
import { plainNote, theirNote } from './notes.js';
import { mateIn } from './score.js';
import { badStory, goodStory, isLoss, story } from './stories.js';
import { afterTake } from './taking.js';
import { riskLine } from './turn_message.js';
import { evidence, hitLines, whyDanger } from './why_danger.js';
import {
  andList,
  capitalise,
  movedWords,
  moveWords,
  paragraphs,
  pieceAndPoints,
  swapSides,
  TAB_TITLES,
} from './words.js';

/** What the move at `ply` does. `name` is who played it: 'You' or the opponent's name. */
export function theirMoveMessage(game, ply, name) {
  const pos = positionAt(game.fen0, game.moves.slice(0, ply));
  const move = pos.fromUci(game.moves[ply]);
  if (!move) return null;
  const isYours = name === 'You';
  const after = positionAt(game.fen0, game.moves.slice(0, ply + 1));
  const targets = targetsOf(pos, move).filter(square => after.board[square]);
  let effects = theirNote(pos, move, isYours);
  if (!effects.length) {
    const note = plainNote(pos, move);
    if (note) effects = [isYours ? note : swapSides(note)];
  }
  return {
    tone: 'calm',
    title: movedWords(name, pos, game.moves[ply]),
    pos: after,
    tabs: [
      {
        key: 'what',
        title: 'What it does',
        html: paragraphs(
          effects.length ? `${capitalise(effects.slice(0, 2).join(', and '))}.` : "It doesn't attack anything new.",
        ),
        lines: targets
          .slice(0, 3)
          .map(square => ({ from: chess.moveTo(move), to: square, who: isYours ? 'you' : 'they' })),
        marks: [],
        base: after,
        last: [chess.moveFrom(move), chess.moveTo(move)],
      },
    ],
  };
}

/**
 * How good your move was, and why. `record` is the move's record from buildRecord.
 * `tried` is the record of a blunder you took back before you played this, if there was one.
 */
export function feedbackMessage(game, record, tried) {
  const base = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const after = positionAfter(base, [record.uci]);
  const isSlip = SLIPS.includes(record.cls);
  const bad = badStory(game, record);
  const good = goodStory(game, record);
  const grade = record.cls === 'book' && !record.only ? ': a standard opening move' : ` was ${verdict(record)}`;
  let tone = 'good';
  if (isSlip) tone = record.cls === 'miss' ? 'calm' : 'danger';

  const tabs = [feedbackWhyTab(game, record, base, after), whatNextTab(record, base, after, isSlip, bad)];
  const isFine = record.best === record.uci || ['best', 'excellent', 'book'].includes(record.cls);
  if (good && !isFine) tabs.push(betterMoveTab(base, record, good, 'What was better?'));
  if (tried) tabs.push(whatYouStoppedTab(game, base, tried));
  return {
    tone,
    title: moveWords(base, base.fromUci(record.uci)) + grade,
    pos: after,
    tabs: tabs.filter(Boolean),
    buttons: [],
    record,
  };
}

function feedbackWhyTab(game, record, base, after) {
  const explained = explain(game, record);
  let { lines } = explained;

  // The piece your move left to be taken, and why it can be.
  const { hang } = record;
  const wasHung = SLIPS.includes(record.cls) && record.flags.includes('hung') && hang && after.board[hang.sq];
  const reason = wasHung ? whyHung(game, record, base, after) : null;
  if (reason && reason.cause && !hang.already) {
    lines = [reason.cause, reason.math];
    if (!hang.moved) lines.unshift(`That leaves your ${hang.name} on ${chess.squareName(hang.sq)} to be taken.`);
  }

  const isStillWinning = record.soft && record.sa > 300 && mateIn(record.sa) >= 0;
  const risk = record.risk ? afterTake(base, [record.uci], record.risk.take, record.risk, base.turn) : null;
  return {
    key: 'why',
    title: TAB_TITLES.why,
    html: paragraphs(
      lines.filter(Boolean).join(' '),
      isStillWinning && "You're still well ahead, so it doesn't cost you the game.",
      risk && riskLine(risk),
    ),
    evidence: evidence(reason),
    after: paragraphs(tipAgain(game, record, explained.tip)),
    lines: hitLines(reason),
    marks: reason ? [[reason.square, 'r']] : [],
    base: after,
    last: [record.from, record.to],
  };
}

function whyHung(game, record, base, after) {
  const { hang } = record;
  const history = recentPositions(game.fen0, game.moves.slice(0, record.ply).concat(record.uci), 14);
  const reason = whyDanger(history, hang.sq);
  if (hang.moved && chess.isCapture(base.fromUci(record.uci))) {
    // You captured something there, so it isn't free: say what was swapped for what.
    const given = chess.typeAt(after, hang.sq);
    const got = chess.typeAt(base, record.to) || chess.PAWN;
    const isBadSwap = chess.POINTS[got] < chess.POINTS[given];
    reason.math = isBadSwap ? `You give up ${pieceAndPoints(given)} and only get ${pieceAndPoints(got)} for it.` : '';
  }
  return reason;
}

/** What they can do after your move, if it's worth showing. */
function whatNextTab(record, base, after, isSlip, bad) {
  const last = [record.from, record.to];
  if (isSlip && bad && (isLoss(bad) || record.hang)) {
    return { key: 'next', title: 'What can they do now?', story: bad, last };
  }
  if (record.loss < 10 || !record.refU || !record.refU.length) return null;
  // Nothing big is lost at once, but it still hurts: show how they answer.
  const answer = story(after, record.refU, { you: base.turn, want: 'show', max: 5 });
  if (!answer.steps.length) return null;
  return {
    key: 'next',
    title: 'How would they answer?',
    story: Object.assign(answer, { base: after, kind: 'bad' }),
    last,
  };
}

function whatYouStoppedTab(game, base, tried) {
  const bad = badStory(game, tried);
  if (!bad) return null;
  return {
    key: 'tried',
    title: 'What did you stop?',
    lead: `You first tried ${moveWords(base, base.fromUci(tried.uci)).toLowerCase()}.`,
    story: bad,
    last: [tried.from, tried.to],
  };
}

/** The same tip twice in one game is a pattern, so say so and point at the earlier move instead of repeating it like new. */
function tipAgain(game, record, tip) {
  record.tipK = tip ? tip.slice(0, 24) : '';
  if (!tip) return '';
  const [, turn, , , , firstMove] = game.fen0.split(' ');
  const moveNumber = ply => Math.floor((ply + (turn === 'b' ? 1 : 0)) / 2) + (Number(firstMove) || 1);
  const earlier = Object.values(game.recs || {})
    .filter(other => other.ply < record.ply && other.tipK === record.tipK)
    .map(other => moveNumber(other.ply))
    .sort((a, b) => a - b);
  if (!earlier.length) return tip;
  if (earlier.length === 1) return `This also happened on move ${earlier[0]}. ${tip}`;
  const moves = andList(earlier.slice(-3).map(String));
  return `That's ${earlier.length + 1} times this game (also moves ${moves}). ${tip}`;
}
