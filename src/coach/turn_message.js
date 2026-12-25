// What the coach says when it's your turn.
//
// Every message has the same shape: a headline that names the piece and its square, then answers to the questions you'd ask.

import * as chess from '../engine/index.js';
import { advise } from './advice.js';
import { chanceText } from './chance.js';
import { gamePlan } from './checklist.js';
import { dangerMessage, strongestMove } from './danger_message.js';
import { facts } from './facts.js';
import { positionAfter, positionAt, recentPositions } from './lines.js';
import { CLOSE_ENOUGH, dangers, hanging, realAttackers, valueAt } from './position.js';
import { afterTake } from './taking.js';
import { capitalise, moveWords, nameAt, paragraphs, pieceOn, TAB_TITLES, typeName, uncapitalise } from './words.js';

/**
 * @typedef {Object} Message
 * @property {string} tone 'danger', 'chance', 'plan', 'good' or 'calm'
 * @property {string} title
 * @property {Array<Tab>} tabs
 * @property {Position} pos The position on the board.
 * @property {string=} id The same message again keeps what you had open in it.
 * @property {string=} body HTML to show when there are no tabs.
 * @property {string=} start The tab to open first.
 * @property {Array<{act: string, label: string, isMain: boolean}>=} buttons What you can do, apart from asking more.
 * @property {boolean=} askable You can type a question about it.
 * @property {boolean=} isStopped It's about a blunder that was stopped before it counted.
 * @property {MoveRecord=} record The move it's about, when you're looking back.
 * @property {?Danger=} danger
 * @property {Object=} loose Something else of yours that can be taken: { sq, by }.
 *
 * @typedef {Object} Tab One question, and what the board shows while you read the answer.
 * @property {string} key
 * @property {string} title The question.
 * @property {string=} html The answer.
 * @property {string=} after More of the answer, shown below the attackers and protectors.
 * @property {{attackers: Array<number>, protectors: Array<number>}=} evidence The pieces to show in a row.
 * @property {Array<{from: number, to: number, who: string}>=} lines Arrows.
 * @property {Array<Array>=} marks Squares to colour: [square, 'r' for danger, 'g' for a target, 'b' for your own].
 * @property {Object=} note A short label next to a square: { sq, who, text }.
 * @property {Object=} hint A short label next to the suggested move: { from, to, text }.
 * @property {Story=} story Moves to act out.
 * @property {Array<number>=} last The squares of the move just before that story.
 * @property {Array<WayOut>=} ways Moves to choose from.
 * @property {Position=} base The position it's about, if that isn't the one on the board.
 * @property {Checklist=} plan
 * @property {Question=} ask Set when the answer still has to be worked out.
 */

const HISTORY = 14; // how many moves back the coach looks to say when something went wrong

/**
 * @param {string} fen0 The position the game started from.
 * @param {Array<string>} moves The moves since then, like "e2e4".
 * @param {number} side
 * @param {Object} analysis The result of the engine's 'advise' job for this position.
 * @param {boolean|string} showBest True names the strongest move everywhere, 'ways' only among several ways out of danger.
 * @return {Message}
 */
export function turnMessage(fen0, moves, side, analysis, showBest) {
  const pos = positionAt(fen0, moves);
  const advice = advise(pos, side, analysis);
  const history = recentPositions(fen0, moves, HISTORY);
  const context = { pos, side, analysis, advice, showBest, history };
  let message;
  if (advice.danger) {
    message = dangerMessage(context);
  } else if (advice.chance) {
    message = chanceMessage(context);
  } else {
    message = planMessage(context);
  }
  message.pos = pos;
  const risk = advice.danger ? null : addRisk(context, message);
  addLoosePiece(context, message, risk);
  return message;
}

function chanceMessage({ pos, side, analysis, advice: { chance, bestMove } }) {
  const from = chess.moveFrom(bestMove);
  const to = chess.moveTo(bestMove);
  const target = chance.kind === 'mate' ? null : firstTarget(pos, side, chance.story);
  const title = chanceTitle(pos, chance, target, bestMove);
  const attackers = target === null ? [] : realAttackers(pos, target, side);
  const protectors = target === null ? [] : realAttackers(pos, target, side ^ 1);

  const isTrick = chance.kind === 'motif' && chance.motif.type !== 'wins';
  let reason = chance.kind === 'material' ? '' : chanceText(pos, side, chance, bestMove);
  if (isTrick && to === target) {
    reason = reason.replace(/^(One of y|Y)our \w+ can attack /, 'From there it attacks ');
  }
  if (target !== null && (chance.kind === 'material' || (chance.kind === 'motif' && !isTrick))) {
    reason = whyTargetFalls(pos, target, bestMove, attackers, protectors);
  }

  // Name the move. A riddle is no help to someone who can't see it yet.
  const move = uncapitalise(moveWords(pos, bestMove));
  let play = `Play <b>${move}</b>.`;
  if (target !== null && to === target) {
    const what = title.includes(pieceOn(pos, target)) ? 'it' : `their ${pieceOn(pos, target)}`;
    play = `Take ${what} with your <b>${pieceOn(pos, from)}</b>.`;
  } else if (!(chance.kind === 'mate' && chance.mateIn === 1)) {
    const fact = facts(pos, bestMove, analysis.pv).find(f => !['win', 'trade', 'back'].includes(f.kind));
    if (fact && (chance.kind !== 'mate' || fact.kind === 'check')) play = `Play <b>${move}</b>: ${fact.text}.`;
  }

  // The row of attackers and protectors says it best. Without attackers there is no row, so a label says it's free.
  const showsAttackers = attackers.length > 0 && !isTrick && (reason || chance.kind === 'motif');
  const isFree = target !== null && !attackers.length && !protectors.length;
  return {
    tone: 'chance',
    title,
    tabs: [
      {
        key: 'where',
        title: TAB_TITLES.why,
        html: paragraphs(reason ? `${play} ${reason}` : play),
        evidence: showsAttackers ? { attackers, protectors } : null,
        // An arrow in your colour always means "play this", so only draw it for the best move.
        lines: [{ from, to, who: 'you' }],
        marks: (target === null ? chanceSquares(chance, bestMove) : [target]).map(square => [square, 'g']),
        note: isFree ? { sq: target, who: 'you', text: 'Nothing protects it' } : null,
      },
      { key: 'show', title: TAB_TITLES.show, story: chance.story },
    ],
  };
}

/** The first of their pieces that the story takes, if it is already standing where it gets taken. */
function firstTarget(pos, side, { steps }) {
  const capture = steps.find(
    step =>
      step.who === 'you' &&
      step.cap &&
      pos.board[step.to] &&
      chess.sideAt(pos, step.to) !== side &&
      chess.typeAt(pos, step.to) === step.cap,
  );
  return capture ? capture.to : null;
}

function chanceTitle(pos, chance, target, bestMove) {
  if (chance.kind === 'mate') {
    return chance.mateIn > 1 ? 'You can force checkmate' : 'You have a checkmate here';
  }
  const { result } = chance.story;
  const onlyGain = /^You win (?:back )?an? (\w+)( for nothing)?\.$/.exec(result);
  if (target !== null && onlyGain && onlyGain[1] === nameAt(pos, target)) {
    return `You can win their ${pieceOn(pos, target)}`;
  }
  if (chance.kind === 'recapture') return `Take back on ${chess.squareName(chess.moveTo(bestMove))}`;
  if (/^You (win|get) /.test(result)) {
    return result.replace(/^You /, 'You can ').replace(/( for nothing| after trading [\w ,]+)?\.$/, '');
  }
  if (chance.kind === 'through') return 'Get a pawn through';
  if (chance.kind === 'promo') return `Get a new ${typeName(chess.promotionOf(bestMove))}`;
  if (target !== null) return `Their ${pieceOn(pos, target)} is a target`;
  return `You have a strong move with your ${pieceOn(pos, chess.moveFrom(bestMove))}`;
}

function whyTargetFalls(pos, target, bestMove, attackers, protectors) {
  const name = pieceOn(pos, target);
  if (!protectors.length) {
    return attackers.length
      ? `Nothing protects their ${name}, and you're already aiming at it.`
      : `That goes after their ${name}, which nothing protects.`;
  }
  if (attackers.length > protectors.length) {
    return `You have more pieces aimed at their ${name} than they have protecting it.`;
  }
  const isWorthMore = valueAt(pos, target) > valueAt(pos, chess.moveFrom(bestMove));
  return chess.moveTo(bestMove) === target && isWorthMore ? "It's worth more than the piece you take it with." : '';
}

/** The squares to light up when the chance isn't about one piece to take. */
function chanceSquares(chance, bestMove) {
  if (chance.kind === 'promo') return [chess.moveFrom(bestMove)];
  return chance.motif ? (chance.motif.squares || []).slice(1) : [];
}

function planMessage({ pos, side, analysis, advice: { plan }, showBest }) {
  const from = chess.moveFrom(plan.move);
  const to = chess.moveTo(plan.move);
  const others = otherMovesTab(pos, analysis, plan.move);
  let { text } = plan;
  // The title has just said this.
  if (/^Push your .* to [a-h][1-8]$/.test(plan.title)) {
    text = text.replace(/^Push your [a-h]-pawn to [a-h][1-8]\. /, '');
  }
  if (plan.alsoFine && !others) text += ` ${plan.alsoFine}`;
  return {
    tone: 'plan',
    title: plan.title,
    tabs: [
      {
        key: 'idea',
        title: TAB_TITLES.idea,
        html: paragraphs(text, showBest === true && strongestMove(pos, plan.move)),
        lines: [{ from, to, who: 'you' }],
        marks: [[from, 'b']],
        hint: { from, to, text: plan.hint },
      },
      others,
      { key: 'big', title: TAB_TITLES.big, plan: gamePlan(pos, side) },
    ].filter(Boolean),
  };
}

/** Up to three other moves about as good as `best`, by different pieces, each with its reason. */
function otherMovesTab(pos, analysis, best) {
  const root = (analysis.root || []).slice().sort((a, b) => b.score - a.score);
  const ways = [];
  const seen = new Set([chess.moveFrom(best)]);
  for (const option of root) {
    if (option.score < root[0].score - CLOSE_ENOUGH || ways.length >= 3) break;
    const move = pos.fromUci(option.move);
    if (!move || seen.has(chess.moveFrom(move))) continue;
    const [fact] = facts(pos, move);
    if (!fact) continue;
    const from = chess.moveFrom(move);
    const to = chess.moveTo(move);
    seen.add(from);
    const goes = pos.board[to] ? 'takes on' : 'to';
    ways.push({
      key: 'also',
      title: chess.isCastling(move) ? 'Castle' : `${capitalise(nameAt(pos, from))} ${goes} ${chess.squareName(to)}`,
      sub: (fact.kind !== 'attack' && fact.short) || fact.text.replace(/^it /, ''),
      moves: [{ from, to, uci: option.move }],
    });
  }
  if (!ways.length) return null;
  return {
    key: 'also',
    title: TAB_TITLES.also,
    html: paragraphs('These moves are about as good as that one.'),
    ways,
    trio: true,
  };
}

/** The best move leaves something they can take. Without a word about it, it looks like a blunder. Returns that story. */
function addRisk({ pos, side, analysis }, message) {
  if (!analysis.risk) return null;
  const risk = afterTake(pos, [analysis.move], analysis.risk.take, analysis.risk, side);
  if (risk) message.tabs[0].html += paragraphs(riskLine(risk));
  return risk;
}

/** One sentence about a piece you leave to be taken. `risk` comes from afterTake. */
export function riskLine(risk) {
  let but = 'you get enough for it';
  if (risk.mate) {
    but = 'then you checkmate them';
  } else if (risk.net >= 1) {
    but = 'you come out ahead';
  } else if (risk.score < -150) {
    but = 'everything else loses more';
  }
  return `${capitalise(risk.by)} can take ${risk.what}, but ${but}.`;
}

/** Adds a word about anything else of yours that could be taken. */
function addLoosePiece(context, message, risk) {
  const { pos, side, analysis, advice } = context;
  const { danger, chance } = advice;
  if (pos.inCheck() || (chance && chance.kind === 'mate')) return;

  const biggest = hanging(pos, side);
  if (!biggest) {
    if (!danger) addLoosePawn(context, message);
    return;
  }
  const isNamed = danger && danger.to === biggest.sq && (danger.kind === 'piece' || danger.from === biggest.by);
  const loose = isNamed ? hanging(pos, side, biggest.sq) : biggest;
  if (!loose || (risk && chess.parseSquare(analysis.risk.take.slice(2, 4)) === loose.sq)) return;

  message.loose = loose;
  if (danger && danger.kind === 'piece') nameBoth(pos, message, danger, loose);
  addUnlessNamed(
    message,
    pieceOn(pos, loose.sq),
    danger
      ? `Also: their ${pieceOn(pos, loose.by)} could take your ${pieceOn(pos, loose.sq)}.`
      : stillLoose(pos, analysis, loose.sq, loose.by),
  );
}

/** Two pieces in danger at once: names both, the one worth more first. */
function nameBoth(pos, message, danger, loose) {
  const both = [
    { from: danger.from, to: danger.to },
    { from: loose.by, to: loose.sq },
  ].sort((a, b) => valueAt(pos, b.to) - valueAt(pos, a.to));
  message.title = `Your ${both.map(({ to }) => pieceOn(pos, to)).join(' and your ')} are in danger`;
  Object.assign(message.tabs[0], {
    html: paragraphs(
      loose.by === danger.from
        ? `Their ${pieceOn(pos, loose.by)} can take either one.`
        : both.map(({ from, to }) => `Their ${pieceOn(pos, from)} can take your ${pieceOn(pos, to)}.`).join(' '),
    ),
    evidence: null,
    after: '',
    note: null,
    lines: both.map(line => ({ ...line, who: 'they' })),
    marks: both.map(({ to }) => [to, 'r']),
  });
}

/** A pawn is small, but don't talk past it. */
function addLoosePawn({ pos, side, analysis }, message) {
  const attackersOf = square => realAttackers(pos, square, side ^ 1);
  const pawn = dangers(pos, side).find(
    square => chess.typeAt(pos, square) === chess.PAWN && attackersOf(square).length > 0,
  );
  if (pawn === undefined || /your pawn out of danger/.test(message.tabs[0].html)) return;
  const text = stillLoose(pos, analysis, pawn, attackersOf(pawn)[0]);
  if (!message.tabs[0].html.includes(pieceOn(pos, pawn))) appendTo(message.tabs[0], text);
}

function addUnlessNamed(message, name, text) {
  const isNamed = message.tabs[0].html.includes(name) || message.title.includes(name);
  if (!isNamed) appendTo(message.tabs[0], text);
}

function appendTo(tab, text) {
  tab.after = (tab.after || '') + paragraphs(text);
}

/** Something of yours can be taken. Either the best move takes care of it too, or you should know that it doesn't. */
function stillLoose(pos, analysis, square, attacker) {
  const move = pos.fromUci(analysis.move);
  const yours = `your ${pieceOn(pos, square)}`;
  const theirs = `their ${pieceOn(pos, attacker)}`;
  if (chess.moveFrom(move) === square) return `It also gets ${yours} away from ${theirs}.`;
  const after = positionAfter(pos, [analysis.move]);
  if (chess.moveTo(move) === attacker || chess.threatOn(after, square) < 100) {
    return `It also saves ${yours}, which ${theirs} could take.`;
  }
  return `${capitalise(theirs)} can take ${yours}, but this move is worth more.`;
}
