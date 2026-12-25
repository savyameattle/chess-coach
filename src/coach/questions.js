// The questions you'd probably ask next, worked out from the position, and the answers to them.
//
// None of this is a fixed list. A person looks one move ahead, the engine looks many. Wherever those two disagree there is a
// question: a move that looks free but isn't suggested, a suggestion that looks like it loses a piece, something of yours
// that is left under attack, an opponent who didn't take what they could have taken.

import * as chess from '../engine/index.js';
import { factLine, facts } from './facts.js';
import { SLIPS } from './grades.js';
import { leftToTake, needForLeft, whyLeft } from './left_to_take.js';
import { opponentOf } from './levels.js';
import { capturesOn, isRecapture, positionAfter, positionAt } from './lines.js';
import { notTaken, whyNotTaken } from './not_taken.js';
import { dangers, valueAt } from './position.js';
import { mateIn } from './score.js';
import { afterTake, cheapestTake, takeBackQuestion, tempting, temptWords } from './taking.js';
import { walkThroughTheirMove } from './walk_through.js';
import { comesNext, ifThey, insteadQuestion } from './what_next.js';
import { howBadIsIt, isBadlyLost, pieceGap, pointsAhead, whoIsAhead } from './who_is_ahead.js';
import { takeBackQuestions, whyNot } from './why_not.js';
import { capitalise, countPieces, moveWords, nameAt, oneOrMany, paragraphs, pieceOn, uncapitalise } from './words.js';

/**
 * @typedef {Object} Question
 * @property {string} key Unique within a message.
 * @property {string} kind What it is about. The app learns which kinds you ask, and offers those first.
 * @property {string} title The question itself.
 * @property {number} weight How likely you are to wonder about it, from 0 to 100.
 * @property {Array<Object>} need The positions the engine has to look at first, each { after: moves }, with `before: 1` if it
 *     starts from before their last move and `pass: true` if you pass first.
 * @property {function(Array<Object>): Answer} make Turns what the engine found into the answer.
 *
 * @typedef {Object} Answer Has the same fields as a Tab (see turn_message.js), and all of these are optional.
 * @property {string} html
 * @property {Story} story
 * @property {Array<Object>} lines Arrows.
 * @property {Array<Array>} marks Coloured squares.
 * @property {Array<Question>} more The questions that follow from it.
 * @property {Array<Object>} walk Steps to go through one at a time, instead of the fields above.
 *
 * @typedef {Object} Context What the coach is looking at.
 * @property {string} fen0 The position the game started from.
 * @property {Array<string>} moves The moves since then.
 * @property {Position} pos The position now.
 * @property {number} side Your colour.
 * @property {Object} analysis The result of the engine's 'advise' job.
 * @property {number} level The opponent's level, from 1.
 * @property {string} name The opponent's name.
 * @property {?EngineView} theirMove What the engine knows about their last move.
 * @property {boolean=} review You're looking back, so there is no need to say what to play now.
 */

/** The questions on your turn. */
export function turnQuestions(context) {
  const { pos, analysis } = context;
  if (!analysis.move) return [];
  const bestMove = pos.fromUci(analysis.move);
  const scene = { context, bestMove, found: facts(pos, bestMove, analysis.pv) };
  const risk = riskQuestion(context, bestMove);
  const questions = [
    risk || ownPieceQuestion(context, bestMove),
    risk ? null : willTheyTakeBack(context, bestMove),
    ...temptingQuestions(scene),
    suggestionQuestion(scene),
    ...lastMoveQuestions(scene),
    scoreQuestion(context),
  ].filter(Boolean);
  return questions.filter((question, i) => questions.findIndex(other => other.key === question.key) === i);
}

/** The suggestion seems to lose something: what if they take it? */
function riskQuestion(context, bestMove) {
  const { pos, side, analysis } = context;
  const { risk } = analysis;
  const taking = risk && afterTake(pos, [analysis.move], risk.take, risk, side);
  if (!taking) return null;
  const after = positionAfter(pos, [analysis.move]);
  const taker = nameAt(after, chess.moveFrom(after.fromUci(risk.take)));
  const takesMovedPiece = taking.to === chess.moveTo(bestMove);
  const more = [];
  if (taking.couldTakeBack && !taking.back) {
    more.push(takeBackQuestion(context, pos, [analysis.move, risk.take], risk.score, risk.pv));
  }
  const expected = analysis.pv && analysis.pv[1];
  if (expected && expected !== risk.take) more.push(insteadQuestion(context, "What if they don't take?"));
  return {
    key: 'risk',
    kind: 'risk',
    title: takesMovedPiece
      ? `Can't their ${taker} just take my ${nameAt(after, taking.to)}?`
      : `What about my ${pieceOn(after, taking.to)}? Their ${taker} can take it.`,
    weight: takesMovedPiece ? 100 : 84,
    need: [],
    make: () => ({
      html: paragraphs(riskText(taking, risk)),
      story: taking.story,
      lines: [{ from: chess.moveFrom(bestMove), to: chess.moveTo(bestMove), who: 'you' }],
      more: more.filter(Boolean),
    }),
  };
}

function riskText({ mate, net, text }, risk) {
  if (mate) return `They can, but then you checkmate them. ${text}`;
  if (net >= 1) {
    return `They can, but you come out ahead. ${text} In the end you gain about ${net} ${oneOrMany(net, 'point', 'points')}.`;
  }
  return risk.score < -150
    ? `They can. You can't save everything here, and this loses the least. ${text}`
    : `They can, and you get enough for it. ${text}`;
}

/** Something of yours is attacked now, and the suggestion doesn't deal with it. */
function ownPieceQuestion(context, bestMove) {
  const { pos, side, analysis } = context;
  const after = positionAfter(pos, [analysis.move]);
  if (after.inCheck()) return null;
  const [square] = dangers(pos, side)
    .filter(danger => chess.typeAt(pos, danger) > chess.PAWN && danger !== chess.moveFrom(bestMove))
    .filter(danger => chess.threatOn(after, danger) >= 200)
    .sort((a, b) => valueAt(pos, b) - valueAt(pos, a));
  if (square === undefined) return null;
  const gain = move => chess.captureGain(after, chess.moveFrom(move), square, false);
  const [take] = capturesOn(after, square).sort((a, b) => gain(b) - gain(a));
  if (!take) return null;
  const uci = after.uci(take);
  return {
    key: 'left',
    kind: 'risk',
    title: `Isn't my ${pieceOn(pos, square)} still in danger?`,
    weight: 92,
    need: [{ after: [analysis.move, uci] }],
    make: ([result]) =>
      startingWith(
        `Their ${pieceOn(pos, chess.moveFrom(take))} can take it.`,
        ifThey(context, [analysis.move], uci, result),
      ),
  };
}

/** The suggestion takes something that's protected: what if they simply take back? */
function willTheyTakeBack(context, bestMove) {
  const { pos, analysis } = context;
  if (!chess.isCapture(bestMove) || isRecapture(pos, bestMove)) return null;
  const square = chess.moveTo(bestMove);
  const expected = analysis.pv && analysis.pv[1];
  if (expected && expected.slice(2, 4) === chess.squareName(square)) return null; // the suggested line already shows it
  const after = positionAfter(pos, [analysis.move]);
  const take = cheapestTake(after, square);
  if (!take) return null;
  const uci = after.uci(take);
  return {
    key: `they${uci}`,
    kind: 'risk',
    title: `Won't their ${nameAt(after, chess.moveFrom(take))} just take back?`,
    weight: 90,
    need: [{ after: [analysis.move, uci] }],
    make: ([result]) => startingWith('It can.', ifThey(context, [analysis.move], uci, result)),
  };
}

/** Replaces "Say you play ... first." with an answer to the question. */
const startingWith = (words, answer) => ({ ...answer, html: answer.html.replace(/Say you play .*? first\./, words) });

/** The moves that look better than the suggestion. */
function temptingQuestions({ context, bestMove, found }) {
  const { pos, analysis } = context;
  const does = kind => found.some(fact => fact.kind === kind);
  if (does('mate')) return [];
  const isTheSameIdea = ({ move, uci, why }) =>
    uci === analysis.move ||
    (chess.isCapture(bestMove) && chess.isCapture(move) && chess.moveTo(move) === chess.moveTo(bestMove)) ||
    (why === 'save' && chess.moveFrom(move) === chess.moveFrom(bestMove)) ||
    (why === 'develop' && does('develop'));
  return tempting(pos)
    .filter(temptation => !isTheSameIdea(temptation))
    .slice(0, 3)
    .map((temptation, i) => ({
      key: `not${temptation.uci}`,
      kind: temptation.why,
      title: temptWords(pos, temptation),
      weight: temptation.pull + 12 - i * 4,
      need: [{ after: [temptation.uci] }],
      make: ([result]) => {
        const answer = whyNot(context, temptation.uci, result);
        // These questions don't name the exact move, so the answer does.
        if (['save', 'develop', 'attack'].includes(temptation.why)) {
          const move = uncapitalise(moveWords(pos, temptation.move));
          answer.html = answer.html.replace('<p>', `<p>That would be ${move}. `);
        }
        return answer;
      },
    }));
}

/** About the suggestion itself: why it goes backwards, why it trades, or what happens after it. */
function suggestionQuestion({ context, bestMove, found }) {
  const { pos, side, analysis } = context;
  const from = chess.moveFrom(bestMove);
  const to = chess.moveTo(bestMove);
  const piece = nameAt(pos, from);
  const does = kind => found.some(fact => fact.kind === kind);
  const question = { key: 'next', kind: 'next', need: [] };
  const isOddRetreat =
    chess.isRetreat(bestMove, side) &&
    !chess.isCapture(bestMove) &&
    chess.typeAt(pos, from) !== chess.KING &&
    chess.threatOn(pos, from) < 100;
  if (isOddRetreat) {
    return {
      ...question,
      title: `Why move my ${piece} backwards?`,
      weight: 62,
      make: () => comesNextBecause(context, found),
    };
  }
  if (chess.isCapture(bestMove) && does('trade')) {
    const others = found.filter(fact => fact.kind !== 'trade');
    return {
      ...question,
      title: `Why trade my ${piece} for their ${pos.board[to] ? nameAt(pos, to) : 'pawn'}?`,
      weight: 58,
      make: () => comesNextBecause(context, others, whyTrade(pos, side)),
    };
  }
  if (does('mate') || mateIn(analysis.score) === 1) return null;
  return {
    ...question,
    title: `What happens after ${uncapitalise(moveWords(pos, bestMove)).replace(/ on [a-h][1-8]$/, '')}?`,
    weight: chess.isCapture(bestMove) || does('check') ? 26 : 38,
    need: (analysis.pv || []).length < 3 ? [{ after: [analysis.move] }] : [],
    make: ([result]) => {
      if (!result || !result.pv.length) return comesNext(context);
      return comesNext({ ...context, analysis: { ...analysis, pv: [analysis.move, ...result.pv] } });
    },
  };
}

function comesNextBecause(context, found, lead) {
  const answer = comesNext(context);
  const why = found.length ? `${capitalise(factLine(found))}.` : '';
  return { ...answer, html: paragraphs(lead, why) + answer.html };
}

function whyTrade(pos, side) {
  const lead = chess.material(pos, side) - chess.material(pos, side ^ 1);
  if (lead >= 2) return "You're ahead, and every fair trade makes that count for more.";
  return `${lead <= -2 ? 'On its own the trade is even.' : 'The trade itself is even.'} What matters is what comes after.`;
}

/** About the move they just played. */
function lastMoveQuestions({ context, bestMove }) {
  const { pos, side, moves, level, fen0, name, theirMove } = context;
  if (!moves.length) return [];
  const before = positionAt(fen0, moves.slice(0, -1));
  if (before.turn === side || !level) return [];
  const skipped = notTaken(context);
  const isPuzzling = !!skipped && skipped.why !== 'trade';
  const lastMove = before.fromUci(moves[moves.length - 1]);
  const tookSomething = chess.isCapture(lastMove);
  // A quiet move that threatens nothing is rarely a puzzle.
  const isEventful = (theirMove && theirMove.k) || tookSomething || pos.inCheck() || dangers(pos, side).length > 0;
  const mind = mindQuestion(context, skipped, `What was ${name} thinking?`, isEventful ? 42 : 30);
  if (skipped) mind.weight = isPuzzling ? 30 : 56;

  const questions = [];
  if (isPuzzling) {
    const question = notTakenQuestion(context, skipped, 45 + skipped.pull * 0.65);
    const follow = { ...mind, title: 'So what were they thinking?', weight: 85 };
    question.make = ([result]) => {
      const answer = whyNotTaken(context, skipped, result);
      return { ...answer, more: [...(answer.more || []), follow] };
    };
    questions.push(question);
  }
  questions.push(mind);

  // They left something to be taken, and you're about to take it: is it really that simple?
  const square = chess.moveTo(bestMove);
  const left = chess.isCapture(bestMove) ? leftToTake(context, null, square) : null;
  const isTakeBack = tookSomething && chess.moveTo(lastMove) === square;
  if (left && left.isFree && left.ply === moves.length - 1 && !isTakeBack) {
    questions.push({
      key: 'freePiece',
      kind: 'didnt',
      title: `Why did they leave their ${nameAt(pos, square)} on ${chess.squareName(square)}?`,
      weight: chess.typeAt(pos, square) > chess.PAWN ? 86 : 34,
      need: needForLeft(context, left),
      make: results => whyLeft(context, left, results, 'why'),
    });
  }
  return questions;
}

function mindQuestion(context, skipped, title, weight) {
  return {
    key: 'mind',
    kind: 'mind',
    title,
    weight,
    need: skipped ? [{ before: 1, after: [skipped.uci] }] : [],
    make: ([result]) => walkThroughTheirMove(context, skipped && result ? { skipped, result } : null),
  };
}

const notTakenQuestion = (context, skipped, weight) => ({
  key: 'didnt',
  kind: 'didnt',
  title: skipped.title,
  weight,
  need: [{ before: 1, after: [skipped.uci] }],
  make: ([result]) => whyNotTaken(context, skipped, result),
});

/** "Who's winning?", or a sharper question when the pieces say one thing and the position another. */
function scoreQuestion(context) {
  const { pos, side, analysis } = context;
  const gap = pieceGap(pos, side);
  const points = pointsAhead(gap);
  const isDownButAhead = points <= -1 && analysis.score >= 90;
  const isUpButBehind = points >= 1 && analysis.score <= -90;
  const isOdd = !mateIn(analysis.score) && (isDownButAhead || isUpButBehind);
  let title = "Who's winning?";
  if (isOdd) {
    title = isDownButAhead
      ? `How am I ahead when I'm down ${countPieces(gap.they)}?`
      : `How am I behind when I'm up ${countPieces(gap.you)}?`;
  }
  return { key: 'score', kind: 'score', title, weight: isOdd ? 60 : 16, need: [], make: () => whoIsAhead(context) };
}

/** The questions about a move of yours. */
function afterMoveQuestions(context, record) {
  const takeBack = SLIPS.includes(record.cls) ? takeBackQuestions(context, record, record.sa) : [];
  const questions = takeBack.map(question => ({ ...question, weight: 70 }));
  if (record.loss >= 10) {
    questions.push({
      key: 'howbad',
      kind: 'score',
      title: isBadlyLost(record) ? 'Can I still save this?' : 'How bad is it?',
      weight: 50,
      need: [],
      make: () => howBadIsIt(context, record),
    });
  }
  return questions;
}

/** The questions when you look back at a move of theirs. */
function theirMoveQuestions(context) {
  const skipped = notTaken(context);
  const questions = [mindQuestion(context, skipped, 'Walk me through it', 92)];
  if (skipped && skipped.why !== 'trade') questions.push(notTakenQuestion(context, skipped, 91));
  return questions;
}

// The questions about moves already played are kept for each game, so that what you've asked stays answered.
const questionsByGame = new WeakMap();

/**
 * Adds questions to the message about a move that's already been played.
 * @param {Message} message
 * @param {Object} game
 * @param {number} ply Which move.
 * @param {MoveRecord=} record What is known about it, if it was yours.
 * @return {Message}
 */
export function addLookBackQuestions(message, game, ply, record) {
  const theirMove = (game.opp || {})[ply];
  if (!message || (!record && !(theirMove && theirMove.a != null))) return message;
  if (!questionsByGame.has(game)) questionsByGame.set(game, {});
  const kept = questionsByGame.get(game);
  const moves = game.moves.slice(0, record ? ply : ply + 1);
  const key = moves.join() + (record ? record.uci : '');
  if (!kept[key]) {
    const context = {
      fen0: game.fen0,
      moves,
      pos: positionAt(game.fen0, moves),
      side: game.userColor,
      level: game.level,
      name: opponentOf(game).name,
      theirMove,
      analysis: record ? null : { move: theirMove.am, score: theirMove.a, pv: theirMove.apv || [], root: [] },
      review: true,
    };
    const questions = record ? afterMoveQuestions(context, record) : theirMoveQuestions(context);
    kept[key] = questions.map(question => asTab({ ...question, moves, game }));
  }
  addQuestions(message);
  message.askable = false; // the question box is about the position in front of you, not an old one
  message.tabs = message.tabs.concat(kept[key]);
  return message;
}

const asTab = question => ({ key: question.key, title: question.title, weight: question.weight, ask: question });

/** How likely you are to open each of the tabs a message already has. */
const TAB_WEIGHTS = {
  next: 70,
  do: 96,
  show: 90,
  also: 30,
  big: 24,
  better: 88,
  tried: 40,
  flaw: 80,
  trap: 90,
  plan: 60,
};

/**
 * Puts the likely questions on a message. The tabs it already has are questions too, so they get words that fit the
 * position, and a weight to rank them among the others.
 * @param {Message} message
 * @param {Context=} context Without it, only the message's own tabs are changed.
 * @param {function(string): number=} liked How much you like a kind of question, as a factor.
 * @return {Message}
 */
export function addQuestions(message, context, liked = () => 1) {
  const titles = tabQuestions(message);
  message.tabs.slice(1).forEach(tab => {
    tab.weight = TAB_WEIGHTS[tab.key] || 45;
    tab.title = titles[tab.key] || tab.title;
  });
  if (message.tabs.length) message.tabs[0].weight = 0; // it is already open
  const have = new Set(message.tabs.map(tab => tab.key));
  const isYourTurn = context && context.analysis && context.analysis.move && !message.record;
  for (const question of isYourTurn ? turnQuestions(context) : []) {
    // Acting out a win already shows what happens next.
    if (have.has(question.key) || (have.has('show') && question.kind === 'next')) continue;
    message.tabs.push(asTab({ ...question, weight: question.weight * liked(question.kind) }));
  }
  message.askable = true;
  return message;
}

/** The tabs of a message as questions. */
function tabQuestions({ danger, pos, tone, mind, record }) {
  const piece = danger && danger.kind === 'piece' ? nameAt(pos, danger.to) : '';
  let ignore = 'What if I ignore it?';
  if (danger && danger.kind === 'promo') ignore = 'What if I let the pawn through?';
  if (danger && danger.kind === 'mate') ignore = 'How would they checkmate me?';
  if (piece) ignore = `What if I leave my ${piece} there?`;
  let fix = pos && pos.inCheck() ? 'How do I get out of check?' : 'How do I stop it?';
  if (piece) fix = `How do I save my ${piece}?`;
  let better = 'What should I have played?';
  if (record && !SLIPS.includes(record.cls)) better = 'Was there something better?';
  if (mind) better = 'What should they have played?';
  return {
    next: tone === 'danger' && danger ? ignore : '',
    do: fix,
    show: 'Show me how it goes',
    also: 'What else is good here?',
    big: "What's my plan?",
    better,
  };
}
