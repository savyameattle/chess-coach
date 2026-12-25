// Catching a blunder before it counts: when to stop you, and what to say.

import * as chess from '../engine/index.js';
import { QUIET_MATE } from './chance.js';
import { positionAt, recentPositions } from './lines.js';
import { totalPoints } from './position.js';
import { mateIn } from './score.js';
import { goodStory } from './stories.js';
import { evidence, hitLines, whyDanger } from './why_danger.js';
import {
  countPieces,
  escapeHtml,
  moveAnd,
  moveWords,
  nameAt,
  paragraphs,
  pieceOn,
  TAB_TITLES,
  typeName,
} from './words.js';

/**
 * @typedef {Object} Warning
 * @property {string} kind 'mate' (you'd get checkmated), 'lose' (you'd lose something), 'miss' (you'd miss something big),
 *     or 'draw', which the app adds itself.
 * @property {string} title
 * @property {string=} hint A clue that doesn't give the move away.
 * @property {?Story} story What goes wrong, or for 'miss' what you could have had.
 */

/**
 * Decides whether the move in `record` is worth stopping you for. Returns a Warning, or null.
 * It only stops you when the damage can be shown on the board, or when you'd miss a clear win.
 * `bad` is the story of what happens next, `good` the story of the better move. Either can be null.
 */
export function blunderWarning(record, bad, good) {
  if (!isWorthStopping(record, bad)) return null;
  if (bad && bad.mate && record.flags.includes('allowedMate')) {
    return { kind: 'mate', title: 'Hold on. That lets them checkmate you.', story: bad };
  }
  if (good && good.mate && record.flags.includes('missedMate')) return missedMate(good);
  if (bad && bad.result && -bad.net >= 2) {
    if (bad.promo === 'they' && totalPoints(bad.lost) - totalPoints(bad.got) < 3) {
      return { kind: 'lose', title: 'Hold on. That lets their pawn become a queen.', story: bad };
    }
    if (bad.lost.length) return { kind: 'lose', title: `Hold on. ${lossInWords(bad)}`, story: bad };
  }
  const missedSomething = record.flags.includes('missedTactic') || record.flags.includes('missedWin');
  return missedSomething && good && good.result && good.net >= 2 ? missedWin(record, good) : null;
}

function isWorthStopping({ cls, flags, loss, sb: bestScore }, bad) {
  if (cls === 'book') return false;
  // A checkmate in one is worth another look even when you'd still be winning.
  if (flags.includes('missedMate') && mateIn(bestScore) === 1) return true;
  const losesPiece = flags.includes('hung') && bad && bad.result && -bad.net >= 3;
  return loss >= 9 || Boolean(losesPiece);
}

function missedMate(good) {
  const [first] = good.steps;
  return {
    kind: 'miss',
    title:
      good.steps.length > 1 ? 'Look again. You can force checkmate here.' : 'Look again. You have a checkmate here.',
    hint: /[+#]$/.test(first.san) ? 'Look at every check you can give.' : QUIET_MATE,
    story: good,
  };
}

function lossInWords({ gone, lost, steps, traded }) {
  // Name what you really lose, never a piece that was fairly traded.
  const pieces = gone.length ? gone : lost;
  const biggest = Math.max(...pieces);
  const [first] = steps;
  const isAtOnce = steps.length === 1 || (first.who === 'they' && first.cap === biggest && biggest > chess.PAWN);
  if (isAtOnce) return `That leaves your ${typeName(biggest)} to be taken.`;
  if (traded) return `After the trade${traded > 1 ? 's' : ''}, you're down ${countPieces(pieces)}.`;
  return `That ends up losing your ${typeName(biggest)}.`;
}

function missedWin(record, good) {
  if (record.catB === 'recapture') {
    return {
      kind: 'miss',
      title: 'Look again. You can take back.',
      hint: 'They just captured something of yours. What can capture it in return?',
      story: good,
    };
  }
  const isAboutPawn = good.steps[0].promo || totalPoints(good.got) - totalPoints(good.lost) < 2;
  if (good.promo === 'you' && isAboutPawn) {
    return {
      kind: 'miss',
      title: 'Look again. You can get a new queen here.',
      hint: 'Look at your pawn closest to the last row.',
      story: good,
    };
  }
  const gain = good.result.replace(/^You /, '').replace(/( for nothing| after trading [\w ,]+)?\.$/, '');
  return {
    kind: 'miss',
    title: `Look again. You can ${gain} here.`,
    hint: 'Look at every check and every capture you have.',
    story: good,
  };
}

/**
 * The message for a move that was stopped. `stop` is the Warning plus the move's record as `record` and how many `tries` it
 * took so far. `showBest` offers the answer straight away; otherwise it comes after two tries.
 */
export function stopMessage(game, stop, showBest) {
  const record = stop.record;
  const base = positionAt(game.fen0, game.moves.slice(0, record.ply));
  const goesWrong = stop.kind === 'lose' || stop.kind === 'mate';
  const message = {
    tone: 'danger',
    title: stop.title,
    pos: base,
    tabs: [],
    buttons: [{ act: 'anyway', label: 'Play it anyway' }],
    isStopped: true,
  };

  const back = tryAgainText(nameAt(base, record.from), stop.tries, goesWrong);
  if (goesWrong) {
    const victim = whyItFalls(game, stop, base.turn);
    if (victim) {
      message.title = victim.title;
      message.tabs.push(victim.tab);
    }
    const last = [record.from, record.to];
    message.tabs.push({ key: 'next', title: 'What happens', story: stop.story, last, tail: back });
    message.start = 'next';
  } else {
    message.tabs.push({
      key: 'why',
      title: stop.kind === 'draw' ? TAB_TITLES.why : 'A clue',
      html: paragraphs(escapeHtml(stop.hint), back),
      lines: [],
      marks: [],
    });
  }
  if (stop.kind === 'draw') return message;

  const good = goodStory(game, record);
  if (good && goesWrong) message.tabs.push(clueTab(base, record, stop.kind));
  if (good && (stop.tries >= 2 || !goesWrong || showBest)) {
    message.tabs.push(betterMoveTab(base, record, good, 'Show the answer'));
  }
  return message;
}

function tryAgainText(name, tries, goesWrong) {
  if (tries > 1) return `Your ${name} goes back again. Try something else.`;
  return goesWrong
    ? `This hasn't happened yet. Your ${name} goes back, and you can try another move.`
    : `Your ${name} is back where it was. Try another move.`;
}

/** When their first move takes something of yours: which piece, and why it could be taken. */
function whyItFalls(game, stop, side) {
  const record = stop.record;
  const history = recentPositions(game.fen0, game.moves.slice(0, record.ply).concat(record.uci), 14);
  const after = history[history.length - 1].pos;
  const { steps, promo } = stop.story;
  const { who, cap, to: square } = steps[0];
  if (who !== 'they' || !cap || !after.board[square] || chess.sideAt(after, square) !== side) return null;
  const reason = whyDanger(history, square);
  if (!reason.attackers.length || chess.threatOn(after, square) < 100) return null;

  let { title } = stop;
  if (steps.length <= 3 && stop.kind === 'lose' && !promo) {
    const hasTaker = record.refFrom >= 0 && record.refTo === square && after.board[record.refFrom];
    title =
      square === record.to && hasTaker
        ? `Their ${nameAt(after, record.refFrom)} could take your ${nameAt(after, square)} there`
        : `That leaves your ${pieceOn(after, square)} to be taken`;
  }
  return {
    title,
    tab: {
      key: 'why',
      title: TAB_TITLES.why,
      html: paragraphs(reason.cause),
      evidence: evidence(reason),
      after: paragraphs(reason.math),
      lines: hitLines(reason),
      marks: [[square, 'r']],
      base: after,
      last: [record.from, record.to],
    },
  };
}

function clueTab(base, record, kind) {
  const piece = `Look at your ${pieceOn(base, record.bestFrom)}.`;
  let clue = `You could ${record.bestIdea}.`;
  if (kind === 'mate') clue = `${piece} It has a move that avoids checkmate.`;
  else if (/^make a quiet/.test(record.bestIdea)) clue = `${piece} It has a better square.`;
  return { key: 'clue', title: 'Give me a clue', html: paragraphs(clue), lines: [], marks: [[record.bestFrom, 'b']] };
}

/** The tab that acts out the better move. Three moves are enough when it doesn't lead to anything big. */
export function betterMoveTab(base, record, good, title) {
  if (!good.result) good.steps = good.steps.slice(0, 3);
  return {
    key: 'better',
    title,
    lead: moveAnd(moveWords(base, base.fromUci(record.best)), record.whyB),
    story: good,
  };
}
