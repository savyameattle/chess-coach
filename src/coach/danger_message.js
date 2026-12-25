// The coach's message when something of yours is in danger: why, what happens if you ignore it, and what you can do.

import * as chess from '../engine/index.js';
import { ifYouPass } from './danger.js';
import { positionAfter } from './lines.js';
import { between, realAttackers } from './position.js';
import { mateIn } from './score.js';
import { isLoss, story } from './stories.js';
import { motifTargets } from './tricks.js';
import { cantSave, waysOut } from './ways_out.js';
import { dangerNote, evidence, hitLines, whyDanger } from './why_danger.js';
import {
  andList,
  lineName,
  moveWords,
  nameAt,
  paragraphs,
  pieceOn,
  TAB_TITLES,
  TACTIC_NAMES,
  typeName,
  uncapitalise,
} from './words.js';

/** Builds the message for `advice.danger`. `context` is the one turnMessage puts together. */
export function dangerMessage(context) {
  const { danger, chance } = context.advice;
  const { title, why, story: ownStory = danger.story } = DESCRIBE[danger.kind](context, danger);
  const tabs = [{ key: 'why', title: TAB_TITLES.why, ...why }];
  if (ownStory) tabs.push({ key: 'next', title: TAB_TITLES.next, story: ownStory });
  tabs.push(whatToDoTab(context, danger));
  // Sometimes the best answer to a danger is to win something yourself.
  if (chance && chance.story.result && (danger.kind === 'check' || danger.hitsBack)) {
    tabs.push({ key: 'show', title: danger.hitsBack ? 'Hit back' : TAB_TITLES.show, story: chance.story });
  }
  return { tone: 'danger', title, danger, tabs: tabs.filter(Boolean) };
}

const DESCRIBE = {
  check: describeCheck,
  piece: describePiece,
  promo: describePromotion,
  mate: describeMate,
  idea: describeIdea,
};

function describeCheck({ pos, side, history }) {
  const king = pos.kings[side];
  const checkers = chess.attackersOf(pos, king, side ^ 1);
  const [checker] = checkers;
  const name = pieceOn(pos, checker);
  const lastMove = history[history.length - 1].move;
  let how;
  if (lastMove && lastMove.to !== checker && between(checker, king, lastMove.from)) {
    how = `Their ${typeName(lastMove.type)} moved out of the way, and that uncovered a check from their ${name} behind it.`;
  } else if (checkers.length > 1) {
    const names = andList(checkers.map(square => pieceOn(pos, square)));
    how = `Two pieces are attacking your king at once: their ${names}. Only moving the king helps.`;
  } else if (chess.typeAt(pos, checker) === chess.KNIGHT) {
    how = `Their ${name} is attacking your king. A knight jumps, so nothing can block it.`;
  } else if (chess.kingDistance(checker, king) === 1) {
    how = `Their ${name} is attacking your king from the next square.`;
  } else {
    how = `Their ${name} is attacking your king along ${lineName(checker, king)}.`;
  }
  return {
    title: "You're in check",
    why: {
      html: paragraphs(
        how,
        'You have to deal with this before anything else: take the piece, block it, or move your king.',
      ),
      lines: checkers.map(square => ({ from: square, to: king, who: 'they' })),
      marks: [],
    },
  };
}

function describePiece({ pos, side, analysis, history }, danger) {
  const reason = whyDanger(history, danger.to);
  const attacker = pieceOn(pos, danger.from);
  let how = reason.cause;
  let ownStory;
  // It looks protected: show what happens when you take back.
  const ifTakenBack = !reason.math && !danger.isSideThreat ? storyIfYouTakeBack(pos, side, analysis) : null;
  if (ifTakenBack) ownStory = Object.assign(ifTakenBack, { base: danger.story.base, kind: 'threat' });
  if (!how && reason.math) {
    how = `Their ${attacker} is attacking it.`;
  } else if (!how) {
    how =
      `Their ${attacker} is aimed at it. ` +
      (ifTakenBack
        ? takeBackText(pos, reason.protectors[0], ifTakenBack)
        : 'It looks protected, but the moves that follow go their way.');
  }
  const isFork = danger.motif && danger.motif.type === 'fork';
  const alsoFork = isFork ? 'And taking it would also be a fork: it hits two of your pieces at once.' : '';
  return {
    title: `Your ${pieceOn(pos, danger.to)} is in danger`,
    story: ownStory,
    why: {
      html: paragraphs(how),
      evidence: evidence(reason),
      after: paragraphs([reason.math, alsoFork].filter(Boolean).join(' ')),
      lines: reason.attackers.length ? hitLines(reason) : [{ from: danger.from, to: danger.to, who: 'they' }],
      marks: [[danger.to, 'r']],
      note: dangerNote(pos, danger, reason),
    },
  };
}

/** The shortest version of "they take, you take back" that ends with something really lost, or null. */
function storyIfYouTakeBack(pos, side, analysis) {
  const line = analysis.threat && analysis.threat.back;
  if (!line) return null;
  for (let length = 3; length <= Math.min(8, line.length); length++) {
    const loss = story(ifYouPass(pos), line.slice(0, length), { you: side, want: 'lose', max: length });
    const last = loss.steps[loss.steps.length - 1];
    if (loss.steps.length < 3 || last.who !== 'they') continue;
    if (isLoss(loss) && (loss.mate || loss.net < -1)) return loss;
  }
  return null;
}

function takeBackText(pos, protector, { steps }) {
  const reply = steps[2];
  const laterLosses = steps.slice(3).filter(step => step.who === 'they' && step.cap > chess.PAWN);
  const biggest = Math.max(0, ...laterLosses.map(step => step.cap));
  return (
    `It looks protected, but if your ${nameAt(pos, protector)} takes back, ${uncapitalise(reply.text)}` +
    (biggest > reply.cap ? `, and then you lose your ${typeName(biggest)}` : '') +
    '.'
  );
}

function describePromotion({ pos, side }, danger) {
  const guards = realAttackers(pos, danger.to, side).filter(square => square !== danger.to);
  const names = andList(guards.slice(0, 2).map(square => pieceOn(pos, square)));
  return {
    title: `Their pawn on ${chess.squareName(danger.from)} is about to become a queen`,
    why: {
      html: paragraphs(
        "It's one step from the last row. " +
          (guards.length
            ? `Your ${names} can take the new queen, but you'd lose something for it.`
            : `Nothing of yours covers ${chess.squareName(danger.to)}, so you couldn't take the new queen.`),
      ),
      lines: [{ from: danger.from, to: danger.to, who: 'they' }],
      marks: [[danger.from, 'r']],
      note: { sq: danger.from, who: 'they', text: 'One step from a queen' },
    },
  };
}

function describeMate({ pos, side, analysis }, danger) {
  const { from, to, mateIn: movesToMate } = danger;
  const king = pos.kings[side];
  const lands = `Their ${pieceOn(pos, from)} can ${pos.board[to] ? 'take on' : 'go to'} ${chess.squareName(to)}`;
  const isNextToKing = chess.kingDistance(to, king) === 1;
  const helpers = isNextToKing ? chess.attackersOf(pos, to, side ^ 1).filter(square => square !== from) : [];
  let how;
  if (movesToMate > 1) {
    how = `${lands}. From there they can force checkmate in ${movesToMate} moves.`;
  } else if (helpers.length) {
    how =
      `${lands}, and that's checkmate. Your king couldn't take it back, ` +
      `because their ${pieceOn(pos, helpers[0])} covers that square.`;
  } else {
    how = `${lands}, and that's checkmate. Your king would have no safe square left.`;
  }
  const isLost = mateIn(analysis.score) < 0;
  return {
    title: "They're threatening checkmate",
    why: {
      html: paragraphs(
        how,
        isLost && "You can't stop it for good now. Hold out as long as you can: they may still miss it.",
      ),
      lines: [
        { from, to, who: 'they' },
        ...helpers.slice(0, 2).map(square => ({ from: square, to, who: 'they', soft: true })),
      ],
      marks: [[king, 'r']],
      note: {
        sq: to,
        who: 'they',
        text: movesToMate === 1 ? 'Checkmate if they land here' : 'They want this square',
      },
    },
  };
}

/** A trick they are about to play. Squares in its motif are named as they stand after the trick. */
function describeIdea({ pos, side, analysis }, danger) {
  const { from, to, motif } = danger;
  const { type } = motif;
  const after = positionAfter(ifYouPass(pos), [analysis.threat.move]);
  const attacker = pieceOn(pos, from);
  const targets = motifTargets(motif).filter(square => after.board[square] && chess.sideAt(after, square) === side);
  const isDiscoveredCheck = type === 'discheck' || type === 'doublecheck';

  let title = `Watch their ${attacker}`;
  if (type === 'fork') title = `Their ${attacker} is about to fork you`;
  if (type === 'pin' && targets.length) title = `They're about to pin your ${pieceOn(after, targets[0])}`;

  const lines = [
    isDiscoveredCheck ? { from: motif.squares[0], to: pos.kings[side], who: 'they' } : { from, to, who: 'they' },
  ];
  if (type === 'fork') {
    targets.slice(0, 3).forEach(square => lines.push({ from: to, to: square, who: 'they', soft: true, then: true }));
  }
  return {
    title,
    why: {
      html: paragraphs(ideaText(after, danger, attacker, targets)),
      lines,
      marks: targets.map(square => [square, 'r']),
      note: type === 'fork' ? { sq: to, who: 'they', text: 'From here it hits both' } : null,
    },
  };
}

function ideaText(after, { to, motif, story: loss }, attacker, targets) {
  const goes = `Next move their ${attacker} can go to ${chess.squareName(to)}`;
  const [first, second] = targets.map(square => `your ${pieceOn(after, square)}`);
  const [behind, uncovered] = motif.squares || [];
  switch (motif.type) {
    case 'fork': {
      const names = andList(targets.map(square => `your ${pieceOn(after, square)}`));
      return `${goes} and attack ${names} at the same time. You could only save one.`;
    }
    case 'pin':
      return `${goes} and pin ${first || 'a piece'}. That piece then couldn't move without losing what's behind it.`;
    case 'skewer':
      return `${goes} and attack ${first || 'a piece'}. When that moves, they take ${second || "what's behind it"}.`;
    case 'discheck':
    case 'doublecheck':
      return (
        `Their ${pieceOn(after, behind)} is lined up with your king, and their ${attacker} is the only thing ` +
        "in between. When it moves you're in check, so it gets a free move."
      );
    case 'quiet':
      return (
        `${goes}${after.inCheck() ? ', with check' : ''}. ` +
        (loss.mate ? 'From there they can force checkmate.' : `From there ${uncapitalise(loss.result)}`)
      );
    case 'discovered':
      return (
        `When it moves, it uncovers an attack by the ${pieceOn(after, behind)} behind it` +
        (targets.length ? ` on your ${pieceOn(after, uncovered)}` : '') +
        '.'
      );
    case 'defender':
      return (
        `${goes} and take away the only protection of your ` +
        `${after.board[uncovered] ? pieceOn(after, uncovered) : 'piece'}.`
      );
    default:
      return `${goes}, and that sets up ${TACTIC_NAMES[motif.type] || 'a threat'}.`;
  }
}

function whatToDoTab({ pos, side, analysis, advice, showBest }, danger) {
  const ways = waysOut(pos, side, analysis, danger);
  if (!ways.length) return null;
  const [first] = ways;
  const isOnlyMove = ways.length === 1 && first.moves.length === 1;
  let intro = 'Tap one to see it on the board.';
  if (ways.length === 1) intro = isOnlyMove ? 'One move stands out here.' : "There's one good way out.";

  // The best move sometimes leaves the piece to be taken. Say so instead of offering it as a rescue.
  const lostAnyway = danger.kind === 'piece' ? cantSave(pos, side, analysis, danger.to) : '';
  if (lostAnyway) {
    intro = lostAnyway;
    if (first.best && first.key === 'counter') {
      first.title = pos.board[chess.moveTo(advice.bestMove)] ? 'Take something first' : 'Attack something first';
    }
    if (first.best && first.key === 'other') first.title = 'Let it go, and play';
  }
  return {
    key: 'do',
    title: TAB_TITLES.do,
    html: paragraphs(intro, showBest && !isOnlyMove && strongestMove(pos, advice.bestMove)),
    ways: ways.map(way => ({ ...way, best: Boolean(showBest) && way.best })),
  };
}

export const strongestMove = (pos, move) => `Strongest move: <b>${moveWords(pos, move).toLowerCase()}</b>.`;
