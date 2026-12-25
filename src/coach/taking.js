// "What if they just take it?" Follows a capture to the end and says how it turns out, and finds the captures and other
// moves that look tempting at first sight.

import * as chess from '../engine/index.js';
import { capturesOn, isRecapture, lineCost, positionAfter } from './lines.js';
import { CLOSE_ENOUGH, dangers, kingStuck, leftBehind, mobility, threatTargets, valueAt } from './position.js';
import { wouldBe } from './results.js';
import { mateIn } from './score.js';
import { story } from './stories.js';
import { moveWords, moveWordsIn, nameAt, ownedPiece, paragraphs, pieceOn, typeName, uncapitalise } from './words.js';

/**
 * @typedef {Object} TakeResult
 * @property {string} by "their knight"
 * @property {string} what "your bishop"
 * @property {number} to The square of the capture.
 * @property {string} text What you play next and why it works.
 * @property {Story} story
 * @property {number} net What you gain in the end, in points.
 * @property {number} score What the engine makes of the position after the capture.
 * @property {boolean} mate You can force checkmate.
 * @property {boolean} back Your answer is to take back.
 * @property {boolean} couldTakeBack
 */

/**
 * They take something: what do you do then?
 * @param {Position} origin Where the story starts.
 * @param {Array<string>} movesBefore The moves played before they take.
 * @param {string} take Their capture.
 * @param {Object} result What the engine found after the capture.
 * @param {number} you
 * @param {boolean=} isPast They could have taken it but didn't, so it's all "you'd" instead of "you".
 * @return {?TakeResult}
 */
export function afterTake(origin, movesBefore, take, result, you, isPast) {
  const start = positionAfter(origin, movesBefore);
  const capture = start && start.fromUci(take);
  const reply = result && result.pv && result.pv[0];
  if (!capture || !reply) return null;
  const taken = positionAfter(start, [take]);
  const answer = taken.fromUci(reply);
  if (!answer) return null;

  const to = chess.moveTo(capture);
  const line = [...movesBefore, take, ...result.pv];
  const mate = mateIn(result.score) > 0;
  const net = lineCost(origin, line, you, movesBefore.length + 8);
  const { acted, winsLater } = actOut(origin, line, you, movesBefore.length, mate, net);
  const outcome = {
    by: `their ${nameAt(start, chess.moveFrom(capture))}`,
    what: start.board[to] ? `your ${nameAt(start, to)}` : 'your pawn',
    to,
    story: acted,
    net,
    score: result.score,
    mate,
    back: chess.moveTo(answer) === to,
    couldTakeBack: capturesOn(taken, to).length > 0,
  };
  const after = positionAfter(taken, [reply]);
  const left = outcome.back ? null : leftBehind(start, capture, answer);
  const job = left ? jobLeft(start, taken, capture, left, you) : '';
  if (mate && !after.legal().length) {
    outcome.text = `${job}${moveWords(taken, answer)} is checkmate.`;
    return outcome;
  }
  const prize = acted.steps.slice(movesBefore.length + 2).find(step => step.who === 'you' && step.cap > chess.PAWN);
  const say = [answerText(outcome, stepWords(taken, answer, after), job, isPast)];
  if (mate) {
    say.push(whyItIsMate(after, you, line.slice(movesBefore.length + 2)));
  } else if (prize) {
    const taking = uncapitalise(moveWordsIn(origin, line, acted.steps.indexOf(prize))).replace(
      'takes ',
      'takes their ',
    );
    const lost = chess.POINTS[chess.typeAt(start, to) || chess.PAWN];
    say.push(prizeText(prize, taking, lost, net, winsLater, isPast));
  }
  outcome.text = say.filter(Boolean).join(' ');
  return outcome;
}

/** Acts out the line until you're better off than before, or it's checkmate. */
function actOut(origin, line, you, before, mate, net) {
  const isDone = length =>
    mate ? length >= line.length : lineCost(origin, line, you, length) >= 1 && (length - before) % 2 === 0;
  const longest = Math.min(before + (mate ? 11 : 6), line.length);
  let length = before + 2;
  while (length < longest && !isDone(length)) length++;
  const winsLater = !mate && net >= 1 && !isDone(length);
  const want = mate || net >= 1 ? 'win' : 'show';
  const acted = story(origin, line.slice(0, length), { you, want, max: 11, all: true });
  Object.assign(acted, { base: origin.clone(), kind: 'good' });
  // The acted part stops before the win arrives, so its own result would say the opposite of the words.
  if (winsLater) acted.result = '';
  return { acted, winsLater };
}

/** "knight takes pawn on e5, with check" */
const stepWords = (pos, move, after) => uncapitalise(moveWords(pos, move)) + (after.inCheck() ? ', with check' : '');

/** What the capturing piece was doing where it stood, which it no longer does: "Their knight on f6 was guarding d5. " */
function jobLeft(start, taken, capture, left, you) {
  const doing = {
    guard: left.only ? 'was the only piece guarding' : 'was helping to guard',
    block: 'was blocking the way to',
  }[left.kind];
  const target = taken.board[left.sq] ? ownedPiece(taken, left.sq, you) : chess.squareName(left.sq);
  return `Their ${pieceOn(start, chess.moveFrom(capture))} ${doing} ${target}. `;
}

/** What you play after they take. */
function answerText({ back, couldTakeBack, mate }, step, job, isPast) {
  if (back) return `${isPast ? "You'd take back" : 'You take back'}: ${step}.`;
  const surprises = couldTakeBack && !mate;
  if (isPast) {
    const warning = surprises ? "You wouldn't take back. " : '';
    const play = job ? "Without it there, you'd play" : "You'd play";
    return `${warning}${job.replace(' was ', ' is ')}${play} ${step}.`;
  }
  return `${surprises ? "Don't take back. " : ''}${job}${job ? 'Now you play' : 'You play'} ${step}.`;
}

/** Why their king can't get away. `rest` is the line after your answer. */
function whyItIsMate(after, you, rest) {
  if (!after.inCheck()) return '';
  const king = after.kings[after.turn];
  const checkers = chess.attackersOf(after, king, you);
  const canOnlyBlock = after.legal().every(move => {
    return chess.moveFrom(move) !== king && !checkers.includes(chess.moveTo(move));
  });
  const target = uci => uci.slice(2, 4);
  const youTakeEach = rest.length > 1 && rest.every((uci, i) => i % 2 === 0 || target(uci) === target(rest[i - 1]));
  let block = '';
  if (canOnlyBlock) {
    block = `All they can do is put something in the way${youTakeEach ? ', and you take whatever they put there' : ''}.`;
  }
  return [kingStuck(after, you), block].filter(Boolean).join(' ');
}

/** The next piece you take: `taking` is that move in words, and `lost` what their capture cost you, in points. */
function prizeText(prize, taking, lost, net, winsLater, isPast) {
  const worth = chess.POINTS[prize.cap];
  if (winsLater) {
    let extra = 'something extra';
    if (net >= 3) extra = 'another piece';
    if (net >= 5) extra = 'a rook or more';
    return `Then your ${taking}${worth === lost ? ", so you're level again" : ''}, and a few moves later you win ${extra}.`;
  }
  if (!isPast) return `Then your ${taking}.`;
  return `And after that you'd win ${net >= 1 && worth - lost >= 2 ? `a ${typeName(prize.cap)}` : 'something back'}.`;
}

/** The capture on `square` with the least valuable piece. */
export const cheapestTake = (pos, square) =>
  capturesOn(pos, square).sort((a, b) => valueAt(pos, chess.moveFrom(a)) - valueAt(pos, chess.moveFrom(b)))[0];

/**
 * @typedef {Object} Temptation A move that pulls at you at first sight.
 * @property {number} move
 * @property {string} uci
 * @property {string} why 'mate', 'promo', 'free', 'win', 'trade', 'back', 'castle', 'save', 'check', 'attack' or 'develop'.
 * @property {number} pull How strongly it pulls.
 * @property {number} tie Decides between moves with the same pull.
 * @property {number=} at The square it attacks.
 */

/** The moves that pull at you at first sight, at most one of each kind, the strongest first. */
export function tempting(pos) {
  const context = {
    pos,
    side: pos.turn,
    inDanger: dangers(pos, pos.turn),
    isOpening: chess.gamePhase(pos) === 'opening',
  };
  const best = {};
  for (const move of pos.legal()) {
    const found = temptation(context, move);
    if (!found) continue;
    const { group, ...pull } = found;
    const tie = -valueAt(pos, chess.moveFrom(move)) / 1e4; // the cheaper piece first
    const candidate = { move, uci: pos.uci(move), tie, ...pull };
    if (!best[group] || candidate.pull + candidate.tie > best[group].pull + best[group].tie) best[group] = candidate;
  }
  return Object.values(best).sort((a, b) => b.pull - a.pull);
}

/** The pull of one move, as { group, why, pull }, or null. Only the strongest move of each group is kept. */
function temptation({ pos, side, inDanger, isOpening }, move) {
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const type = chess.typeAt(pos, from);
  const after = positionAfter(pos, [pos.uci(move)]);
  const isCheck = after.inCheck();
  if (isCheck && !after.legal().length) return { group: 'mate', why: 'mate', pull: 120 };
  if (chess.promotionOf(move)) {
    return chess.promotionOf(move) === chess.QUEEN ? { group: 'promo', why: 'promo', pull: 90 } : null;
  }
  if (chess.isCapture(move)) return captureTemptation(pos, move, after);
  if (chess.isCastling(move)) return { group: 'castle', why: 'castle', pull: isOpening ? 40 : 30 };
  if (chess.threatOn(after, to) >= 100) return null;
  if (inDanger.includes(from) && type > chess.PAWN) {
    return { group: `save${from}`, why: 'save', pull: 30 + chess.VALUE[type] / 30, tie: mobility(after, to) / 100 };
  }
  if (isCheck) return { group: 'check', why: 'check', pull: 27 };
  const bigTarget = threatTargets(pos, move).find(square => valueAt(pos, square) >= chess.VALUE[chess.ROOK]);
  if (bigTarget !== undefined) return { group: 'attack', why: 'attack', pull: 25, at: bigTarget };
  const isMinor = type === chess.KNIGHT || type === chess.BISHOP;
  if (isOpening && isMinor && chess.MINOR_HOME_SQUARES[side].includes(from)) {
    return { group: 'develop', why: 'develop', pull: 22, tie: chess.attacksFrom(after, to).length / 100 };
  }
  return null;
}

function captureTemptation(pos, move, after) {
  const to = chess.moveTo(move);
  const value = valueAt(pos, to) || chess.VALUE[chess.PAWN];
  const gain = chess.captureGain(pos, chess.moveFrom(move), to, chess.isEnPassant(move));
  const group = `capture${to}`;
  if (gain >= 90) {
    const isGuarded = chess.attackersOf(after, to, after.turn).length > 0;
    return { group, why: isGuarded ? 'win' : 'free', pull: 22 + value / 11 };
  }
  if (gain <= -60 || value < 250) return null;
  return isRecapture(pos, move) ? { group, why: 'back', pull: 48 } : { group, why: 'trade', pull: 20 + value / 60 };
}

/** The same pull, as the question it makes you ask. */
export function temptWords(pos, { move, why, at }) {
  const from = chess.moveFrom(move);
  const square = chess.squareName(chess.moveTo(move));
  const piece = nameAt(pos, from);
  const target = pos.board[chess.moveTo(move)] ? pieceOn(pos, chess.moveTo(move)) : 'pawn';
  return {
    mate: "Isn't that checkmate?",
    promo: "Can't I get a new queen?",
    free: `Isn't their ${target} free to take?`,
    win: `Can't I take their ${target}?`,
    trade: `Should I trade my ${piece} for their ${target}?`,
    back: `Shouldn't I take back on ${square}?`,
    castle: 'Should I castle first?',
    save: `Shouldn't I move my ${piece} to safety?`,
    check: `What about check with my ${piece} on ${square}?`,
    attack: why === 'attack' ? `Can I attack their ${nameAt(pos, at)} with my ${piece}?` : '',
    develop: `Should I bring out my ${pieceOn(pos, from)} first?`,
  }[why];
}

/**
 * The question "Can't I just take back?".
 * @param {Object} context
 * @param {Position} origin
 * @param {Array<string>} movesBefore The moves up to and including their capture.
 * @param {number} bestScore What the best answer to their capture is worth to you.
 * @param {Array<string>} bestLine The best answer, and the moves after it.
 * @return {?Question} Null if you can't take back.
 */
export function takeBackQuestion(context, origin, movesBefore, bestScore, bestLine) {
  const taken = positionAfter(origin, movesBefore);
  if (!taken) return null;
  const move = cheapestTake(taken, chess.parseSquare(movesBefore[movesBefore.length - 1].slice(2, 4)));
  if (!move) return null;
  const line = [...movesBefore, taken.uci(move)];
  return {
    key: `back${line.join('')}`,
    kind: 'back',
    title: "Can't I just take back?",
    weight: 95,
    need: [{ after: line }],
    make: ([result]) => {
      const score = -result.score;
      const gap = bestScore - score;
      const full = [...line, ...(result.pv || [])];
      let acted = story(origin, full, { you: context.side, want: 'lose', max: 9 });
      if (!acted.mate && !acted.result) {
        acted = story(origin, full, { you: context.side, want: 'show', max: movesBefore.length + 3 });
      }
      const better = taken.fromUci(bestLine[0]);
      const howMuch = gap > 250 ? 'much stronger' : 'stronger';
      return {
        html: paragraphs(
          `${takeBackVerdict(score, gap, acted)} ${theirAnswer(taken, move, result, context.side)}`.trim(),
          better && gap > CLOSE_ENOUGH ? `${moveWords(taken, better)} is ${howMuch} at that point.` : '',
        ),
        story: { ...acted, base: origin.clone(), kind: 'bad' },
      };
    },
  };
}

function takeBackVerdict(score, gap, acted) {
  if (mateIn(score) < 0) return 'No. They checkmate you.';
  const losesSomething = acted.result && acted.net < 0;
  if (gap <= CLOSE_ENOUGH) {
    return losesSomething
      ? "Yes. You still end up a little behind, but there's nothing better."
      : "Yes, that's fine too.";
  }
  if (losesSomething) return `No. ${wouldBe(acted.result)}`;
  return gap < 120 ? "You can, but it's not the best answer." : 'No, that gives away your advantage.';
}

function theirAnswer(taken, move, result, side) {
  const after = positionAfter(taken, [taken.uci(move)]);
  const answer = result.pv && result.pv[0] ? after.fromUci(result.pv[0]) : 0;
  if (!answer) return '';
  const left = leftBehind(taken, move, answer);
  let job = '';
  if (left) {
    const stops = left.kind === 'guard' ? 'stops guarding' : 'opens the way to';
    const target = taken.board[left.sq] ? ownedPiece(taken, left.sq, side) : chess.squareName(left.sq);
    job = `Your ${nameAt(taken, chess.moveFrom(move))} ${stops} ${target}. `;
  }
  return `${job}They answer with ${stepWords(after, answer, positionAfter(after, [result.pv[0]]))}.`;
}
