// What is the opponent up to?
//
// Every move of theirs is weighed the same way, in this order: they had no choice, it's a mistake, they missed something,
// it's bait, it wants something, it answers you, it has a simple use, or there's nothing behind it.

import * as chess from '../engine/index.js';
import { ifYouPass } from './danger.js';
import { factLine, facts, targetsOf } from './facts.js';
import { opponentOf, sightLine } from './levels.js';
import { capturesOn, positionAfter, positionAt } from './lines.js';
import { dangers } from './position.js';
import { wasWould, yourLoss, yourWin } from './results.js';
import { mateIn, winChance } from './score.js';
import { isLoss, isWin, lossStory, story } from './stories.js';
import {
  andList,
  capitalise,
  movedWords,
  moveWords,
  nameAt,
  paragraphs,
  pieceOn,
  swapSides,
  TAB_TITLES,
  typeName,
  uncapitalise,
} from './words.js';

/**
 * @typedef {Object} EngineView What the engine knows about one of their moves. Saved with the game, so the names stay short.
 * Scores are in hundredths of a pawn.
 * @property {number=} s Their score before the move, if they had played the best one.
 * @property {string=} m That best move.
 * @property {Array<string>=} pv The line that starts with it.
 * @property {number=} a Your score after the move they did play.
 * @property {string=} am Your best answer.
 * @property {Array<string>=} apv The line that starts with it.
 * @property {Array<string>=} t What they would do if you passed.
 * @property {number=} ts Their score then.
 * @property {Array<string>=} k What happens if you take the bait, starting with your capture.
 * @property {string=} how How the opponent picked the move: 'rand' if it didn't think.
 * @property {number=} hurry The seconds they had left, if they were rushing.
 *
 * @typedef {Object} Reading What one of their moves is for.
 * @property {string} kind 'end', 'forced', 'mistake', 'missed', 'bait', 'plan', 'answer', 'deep', 'use' or 'none'.
 * @property {string} short One short sentence for lists.
 * @property {Array<string>} say The full explanation.
 * @property {?Story} plan What they want to do next.
 * @property {?Story} flaw What you can win because of it.
 * @property {?Story} trap What happens if you take the bait.
 * @property {?Story} better What they should have played.
 * @property {Array<Object>} lines Arrows to what it attacks.
 * @property {Position} base The position after it.
 * @property {Array<number>} last Its two squares.
 */

/**
 * @param {Object} game
 * @param {number} ply Which of the game's moves.
 * @param {EngineView=} engineView
 * @return {?Reading}
 */
export function readTheirMove(game, ply, engineView = {}) {
  const scene = setScene(game, ply, engineView);
  if (!scene) return null;
  const reading = scene.isOver ? readEnd(scene) : readPurpose(scene);
  return {
    plan: null,
    flaw: null,
    trap: null,
    better: null,
    lines: scene.targets
      .filter(square => scene.after.board[square])
      .slice(0, 3)
      .map(square => ({ from: scene.to, to: square, who: 'they' })),
    base: scene.after,
    last: [scene.from, scene.to],
    ...reading,
    say: reading.say.filter(Boolean),
  };
}

function readPurpose(scene) {
  scene.gift = findGift(scene);
  scene.missed = findMissed(scene);
  scene.want = findWant(scene);
  scene.bait = findBait(scene);
  const readers = [
    readForced,
    readMistake,
    readMissed,
    readBait,
    readThreat,
    readTakeBack,
    readOutOfCheck,
    readEscape,
    readProtection,
    readDeepPlan,
    readUse,
    readOldThreat,
    readNothing,
  ];
  let reading;
  for (const read of readers) {
    reading = read(scene);
    if (reading) break;
  }
  if (!['mistake', 'missed', 'bait', 'forced'].includes(reading.kind)) addVerdict(scene, reading);
  if (scene.isCheck) {
    reading.short = reading.short.includes('Gives check.')
      ? reading.short.replace('Gives check.', 'Check.')
      : `Check. ${reading.short}`;
  }
  return reading;
}

/** Everything the readers need to know about the move. */
function setScene(game, ply, engineView) {
  const before = positionAt(game.fen0, game.moves.slice(0, ply));
  const uci = game.moves[ply];
  const move = before.fromUci(uci);
  if (!move) return null;
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const after = positionAfter(before, [uci]);
  const type = chess.typeAt(before, from);
  const captured = chess.isCapture(move) ? chess.typeAt(before, to) || chess.PAWN : 0;

  const found = facts(before, move)
    .filter(fact => fact.kind !== 'evade')
    .map(fact => ({ kind: fact.kind, text: swapSides(fact.text) }));
  // They took something and you can't take back: say that, not the capture you just watched.
  if (captured && found.length && found[0].kind === 'win' && !chess.attackersOf(after, to, after.turn).length) {
    found[0].text = `none of your pieces can take back, so that ${typeName(captured)} was free`;
  }
  let whatItDoes = '';
  let firstThing = '';
  if (found.length) {
    whatItDoes = `${capitalise(factLine(found))}.`;
    firstThing = `${capitalise(found[0].text.replace(/^it /, ''))}.`;
  } else if (chess.describe(before, move).has('develop')) {
    whatItDoes = `It brings the ${typeName(type)} into the game.`;
    firstThing = `Brings out the ${typeName(type)}.`;
  }

  const { s: bestScore, a: yourScore } = engineView;
  const hasScores = bestScore != null && yourScore != null;
  const isBest = uci === engineView.m;
  const costInChances = hasScores && !isBest ? Math.max(0, winChance(bestScore) - winChance(-yourScore)) : 0;
  const cost = hasScores ? bestScore + yourScore : 0;
  return {
    engineView,
    level: opponentOf(game),
    before,
    after,
    move,
    from,
    to,
    type,
    captured,
    you: after.turn,
    facts: found,
    whatItDoes,
    firstThing,
    targets: targetsOf(before, move),
    isCheck: after.inCheck(),
    isOver: !after.legal().length,
    isBook: game.fen0 === chess.START && ply < 16 && chess.bookMoves(game.moves.slice(0, ply)).includes(uci),
    hasScores,
    isBest,
    costInChances, // in percent
    cost, // in hundredths of a pawn
    isWeak: !isBest && (costInChances >= 5 || cost >= 170),
  };
}

const isKnownLine = line => !!line && line.length > 0;

/** What the move lets you win, or null. */
function findGift({ engineView, after, you }) {
  if (!isKnownLine(engineView.apv)) return null;
  const gift = story(after, engineView.apv, { you, want: 'win' });
  return isWin(gift) ? { ...gift, base: after, kind: 'good' } : null;
}

/** What their best move would have won, or null. */
function findMissed({ engineView, before, you, hasScores, isBest }) {
  if (!hasScores || isBest || !isKnownLine(engineView.pv)) return null;
  const missed = story(before, engineView.pv, { you, want: 'lose' });
  return isLoss(missed) && (missed.mate || missed.net <= -2) ? missed : null;
}

/** What they want to do next: { story, isNew }, or null. */
function findWant({ engineView, before, after, you, to, isCheck }) {
  if (!isKnownLine(engineView.t) || isCheck) return null;
  const passed = ifYouPass(after);
  const plan = lossStory(passed, engineView.t, you);
  if (!plan || !plan.steps.length) return null;
  const [first] = plan.steps;
  // A plan only counts if passing would really cost you: otherwise it's just how the engine happened to fill the line.
  const { ts: scoreIfYouPass, a: yourScore } = engineView;
  const costOfPassing = scoreIfYouPass != null && yourScore != null ? scoreIfYouPass + yourScore : Infinity;
  const isReal = isLoss(plan) && (plan.mate || costOfPassing >= (first.cap ? 60 : 150));
  if (!isReal) return null;

  const earlier = positionAfter(before, [first.uci]); // null if they couldn't have played it a move ago
  let isNew = first.from === to || !earlier;
  if (!isNew && plan.mate) {
    const wasMate =
      plan.steps.length === 1 ? earlier.inCheck() && !earlier.legal().length : mateIn(engineView.s || 0) > 0;
    isNew = !wasMate;
  } else if (!isNew && first.cap) {
    isNew = chess.captureGain(before, first.from, first.to, false) < 60;
  }
  return { story: { ...plan, base: passed, kind: 'threat' }, isNew };
}

/** What happens if you take the piece they left, or null if it isn't bait. */
function findBait({ engineView, after, you }) {
  if (!engineView.k || engineView.k.length < 2) return null;
  const bait = story(after, engineView.k, { you, want: 'lose' });
  const isReal = bait.steps.length > 1 && isLoss(bait);
  return isReal ? { ...bait, base: after, kind: 'bait' } : null;
}

/** The better move acted out, if theirs was weak enough to show it. */
function betterStory({ engineView, before, you, isWeak, missed }) {
  if (!isWeak || !isKnownLine(engineView.pv)) return null;
  const options = missed ? { you, want: 'lose' } : { you, want: 'show' };
  const better = story(before, engineView.pv, options);
  return better.steps.length ? { ...better, base: before, kind: 'better' } : null;
}

// The readers. Each returns the reading if the move is of its kind, and null otherwise.

function readEnd({ isCheck, after }) {
  if (isCheck) return { kind: 'end', short: 'Checkmate.', say: [whyMated(after).text('your', 'their')] };
  return {
    kind: 'end',
    short: 'That leaves you no legal move.',
    say: ["You're not in check but have no legal move. That's called stalemate, and it's a draw."],
  };
}

function readForced({ before, whatItDoes, want }) {
  if (before.legal().length > 1) return null;
  const why = before.inCheck() ? 'They were in check, and this' : 'This';
  return {
    kind: 'forced',
    short: 'Their only legal move.',
    say: [`They had no choice. ${why} was the only legal move.`, whatItDoes],
    plan: want && want.story,
  };
}

function readMistake(scene) {
  const { gift, isBook, isBest, cost, costInChances, engineView, to, whatItDoes } = scene;
  if (!gift || isBook) return null;
  const isBig = gift.net >= 3 && cost >= 200 && !isBest;
  const allowsMate = gift.mate && !(mateIn(engineView.s) < 0);
  if (costInChances < 10 && !isBig && !allowsMate) return null;
  const aim = whatTheyWanted(scene);
  let why = "I can't see what they were after.";
  if (scene.facts.length) why = `It does do something: ${uncapitalise(whatItDoes)}`;
  if (aim) why = `They probably wanted to ${aim}.`;
  const [first] = gift.steps;
  const missed =
    first.to === to && first.cap
      ? `They missed that the ${typeName(first.cap)} can be taken there`
      : 'What they missed';
  return {
    kind: 'mistake',
    short: 'Looks like a mistake.',
    say: [why, `${missed}: ${yourWin(gift.result)}`, whyTheyMissedIt(scene)],
    flaw: gift,
    better: betterStory(scene),
  };
}

function readMissed(scene) {
  const { missed, isBook, costInChances, before, whatItDoes, want } = scene;
  if (!missed || isBook || costInChances < 10) return null;
  const [first] = missed.steps;
  const target = `your ${typeName(first.cap)} on ${chess.squareName(first.to)}`;
  let short = `They missed ${uncapitalise(moveWords(before, before.fromUci(first.uci)))}, which was stronger.`;
  if (first.cap) short = `They could have taken ${target} and didn't.`;
  if (missed.mate) short = 'They missed a checkmate.';
  const something =
    first.cap && !missed.mate ? `They had something better: taking ${target}.` : 'They had something better.';
  return {
    kind: 'missed',
    short,
    say: [
      `${something} ${wasWould(missed.result)}`,
      whatItDoes && `What they played instead: ${uncapitalise(whatItDoes)}`,
      whyTheyMissedIt(scene),
    ],
    better: betterStory(scene),
    plan: want && want.story,
  };
}

function readBait(scene) {
  const { bait, level, to, whatItDoes } = scene;
  if (!bait) return null;
  const [first] = bait.steps;
  const piece = typeName(first.cap);
  const aim = first.to === to ? whatTheyWanted(scene) : '';
  return {
    kind: 'bait',
    short: `Careful: that ${piece} is bait.`,
    say: [
      `It looks like you can take their ${piece} on ${chess.squareName(first.to)} for free. If you do, ${yourLoss(bait.result)}`,
      aim ? `What the move is for: to ${aim}.` : whatItDoes,
      bait.steps.length - 1 > level.sees &&
        `${level.name} doesn't look that far ahead, so it may not be on purpose. It still works.`,
    ],
    trap: bait,
  };
}

function readThreat({ want, captured, facts: found, firstThing, whatItDoes, level }) {
  if (!want || !want.isNew) return null;
  const { steps, mate, base } = want.story;
  const [first] = steps;
  const isLater = !first.cap && !mate;
  const square = chess.squareName(first.to);
  let short;
  if (captured && found.length && ['win', 'trade', 'back'].includes(found[0].kind)) {
    short = firstThing;
  } else if (mate) {
    short = steps.length === 1 ? 'Threatens checkmate.' : 'Building up to checkmate.';
  } else if (isLater) {
    short = `Wants to play ${nameAt(base, first.from)} to ${square} next.`;
  } else {
    short = `Goes after your ${typeName(first.cap)} on ${square}.`;
  }
  const isSameThing = found.length && found[0].kind === 'attack' && !isLater;
  return {
    kind: 'plan',
    short,
    say: [
      found.length && !isSameThing && whatItDoes,
      wantsText(want.story),
      isLater &&
        steps.length + 1 > level.sees &&
        `That's further ahead than ${level.name} usually looks, so it may not be on purpose. It still works.`,
    ],
    plan: want.story,
  };
}

/** The first thing the move does besides `kind`, as a sentence, or ''. */
function otherThing(found, kind) {
  const other = found.find(fact => fact.kind !== kind);
  return other ? `${capitalise(other.text)}.` : '';
}

function readTakeBack({ captured, facts: found, to, want }) {
  if (!captured || !found.some(fact => fact.kind === 'back')) return null;
  return {
    kind: 'answer',
    short: `Takes back your ${typeName(captured)}.`,
    say: [`You had just taken something on ${chess.squareName(to)}, so they took back.`, otherThing(found, 'back')],
    plan: want && want.story,
  };
}

function readOutOfCheck({ before, type, captured, whatItDoes, want }) {
  if (!before.inCheck()) return null;
  let short = captured ? 'Takes the piece that gave check.' : 'Blocks the check.';
  if (type === chess.KING) short = 'Steps out of check.';
  return {
    kind: 'answer',
    short,
    say: ['You gave check, so they had to deal with it.', whatItDoes],
    plan: want && want.story,
  };
}

function readEscape({ facts: found, before, from, type, you, want }) {
  if (!found.some(fact => fact.kind === 'escape')) return null;
  const [attacker] = chess.attackersOf(before, from, you);
  return {
    kind: 'answer',
    short: `Saves the ${typeName(type)} you were attacking.`,
    say: [
      `Your ${attacker === undefined ? 'last move' : pieceOn(before, attacker)} was attacking it.`,
      otherThing(found, 'escape'),
    ],
    plan: want && want.story,
  };
}

function readProtection({ facts: found, want }) {
  const protect = found.find(fact => fact.kind === 'protect');
  if (!protect) return null;
  return {
    kind: 'answer',
    short: `${capitalise(protect.text.replace(/^it /, ''))}.`,
    say: [
      `${capitalise(protect.text)}. You were attacking ${protect.text.includes(' and ') ? 'them' : 'it'}.`,
      otherThing(found, 'protect'),
    ],
    plan: want && want.story,
  };
}

/** A quiet best move whose reward comes later, even if you answer well. */
function readDeepPlan({ isBest, engineView, captured, before, you, whatItDoes, level }) {
  if (!isBest || captured || !engineView.pv || engineView.pv.length < 3) return null;
  const plan = story(before, engineView.pv, { you, want: 'lose', max: 8 });
  const { steps } = plan;
  if (steps.length < 3 || !isLoss(plan)) return null;
  const movesAway = Math.ceil(steps.length / 2);
  const loss = yourLoss(plan.result);
  return {
    kind: 'deep',
    short: `Looks ahead: about ${movesAway} moves from now, ${loss}`,
    say: [
      whatItDoes,
      `There's more to it. It pays off ${movesAway} moves from now, even if you answer well: ${loss}`,
      steps.length - 1 > level.sees
        ? `That's further ahead than ${level.name} usually looks, so it may be luck.`
        : `${level.name} can see that far.`,
    ],
    plan: { ...plan, base: before, kind: 'deep' },
  };
}

function readUse({ firstThing, whatItDoes, isBook, captured, facts: found, before, you, want }) {
  if (!firstThing) return null;
  const isTrade = found.some(fact => fact.kind === 'trade');
  const theirLead = chess.material(before, you ^ 1) - chess.material(before, you);
  return {
    kind: 'use',
    short: isBook && !captured ? `A normal opening move. ${firstThing}` : firstThing,
    say: [
      isBook && 'This is a well-known way to start.',
      whatItDoes,
      isTrade && theirLead >= 2 && "They're ahead, and trading pieces helps whoever is ahead.",
    ],
    plan: want && want.story,
  };
}

function readOldThreat({ want }) {
  if (!want) return null;
  const [first] = want.story.steps;
  return {
    kind: 'plan',
    short: first.cap
      ? `Still going after your ${typeName(first.cap)} on ${chess.squareName(first.to)}.`
      : "Doesn't do much by itself.",
    say: ["This move doesn't do much by itself.", wantsText(want.story).replace(/^Now they want/, 'They still want')],
    plan: want.story,
  };
}

function readNothing({ isBook, isWeak }) {
  if (isBook) return { kind: 'none', short: 'A normal opening move.', say: ['This is a well-known way to start.'] };
  return isWeak
    ? {
        kind: 'none',
        short: "I can't see a point to it.",
        say: ["It doesn't attack, protect or prepare anything I can find."],
      }
    : {
        kind: 'none',
        short: 'A quiet move. No threat behind it.',
        say: ["It doesn't attack anything or protect anything new."],
      };
}

/** Adds how good the move is, for the readings that don't already say so. */
function addVerdict(scene, reading) {
  const { engineView, want, bait, captured, hasScores, isBook, isBest, isWeak, cost, costInChances } = scene;
  if (engineView.t && !want && !bait && !captured) {
    reading.say.push("I looked a few moves ahead and there's no trap behind it.");
  }
  if (!hasScores || isBook || Math.abs(engineView.s) > 2000) return;
  if (isWeak) {
    reading.say.push("It's a weak move: they had something better.");
    reading.better = betterStory(scene);
    if (reading.kind === 'none') reading.say.push(whyTheyMissedIt(scene));
  } else {
    // Once a game is decided the winning chances stop moving, so this looks at the plain score too.
    const isGood = isBest || (costInChances <= 2 && cost <= 60);
    reading.say.push(isGood ? "It's a good move." : "It's decent, but not their best.");
  }
}

/** What they were probably after: "take your knight". */
function whatTheyWanted({ captured, targets, before, isCheck, from, type }) {
  if (captured) return `take your ${typeName(captured)}`;
  if (targets.length) return `go after your ${pieceOn(before, targets[0])}`;
  if (isCheck) return 'give check';
  return chess.threatOn(before, from) >= 100 ? `get their ${typeName(type)} out of danger` : '';
}

const whyTheyMissedIt = ({ engineView, level }) => playedInHaste(engineView, level.name) || sightLine(level);

/** Says so if they were short of time or didn't think, or ''. */
export function playedInHaste({ hurry, how }, name) {
  if (hurry) return `${name} had only ${hurry} seconds left and was rushing.`;
  if (how !== 'rand') return '';
  return `${name} sometimes just plays a move without thinking it through, and this was one of those.`;
}

/** What they want to do next, in a sentence. `plan` is the story of what happens if you do nothing. */
export function wantsText({ steps, mate, result, base }) {
  const [first] = steps;
  const piece = nameAt(base, first.from);
  const square = chess.squareName(first.to);
  if (mate) {
    return steps.length === 1
      ? `They're threatening checkmate: ${piece} to ${square}.`
      : `They're building up to checkmate, starting with ${piece} to ${square}.`;
  }
  if (first.cap) return `Now they want to take your ${typeName(first.cap)} on ${square}.`;
  if (first.promo) return `They want to get a new queen on ${square}.`;
  return `Next they want to move their ${piece} to ${square}. If you let that happen, ${yourLoss(result)}`;
}

/**
 * Why the side to move is checkmated.
 * @return {{by: Array<number>, king: number, text: function(string, string): string}} `text('your', 'their')` puts it in words
 *     for the side that lost, `text('their', 'your')` for the side that won.
 */
export function whyMated(pos) {
  const king = pos.kings[pos.turn];
  const winner = pos.turn ^ 1;
  const checkers = chess.attackersOf(pos, king, winner);
  const [checker] = checkers;
  const [protector] = chess.attackersOf(pos, checker, winner);
  const text = (loserOwns, winnerOwns) => {
    const kingIsStuck = `And every square next to ${loserOwns} king is occupied or covered.`;
    if (checkers.length > 1) {
      const names = andList(checkers.map(square => pieceOn(pos, square)));
      return `${capitalise(winnerOwns)} ${names} both give check, so only moving the king could help. ${kingIsStuck}`;
    }
    let why = 'Nothing can take it or get in between.';
    if (chess.kingDistance(checker, king) === 1) {
      why =
        protector === undefined
          ? 'Nothing can take it.'
          : `${capitalise(loserOwns)} king can't take it, because ${winnerOwns} ${pieceOn(pos, protector)} protects it.`;
    } else if (chess.typeAt(pos, checker) === chess.KNIGHT) {
      why = "Nothing can take it, and a knight's check can't be blocked.";
    }
    return `${capitalise(winnerOwns)} ${pieceOn(pos, checker)} gives check. ${why} ${kingIsStuck}`;
  };
  return { by: checkers, king, text };
}

/** The message about one of their moves. `isLive` means the board already shows it. */
export function mindMessage(game, ply, engineView, isLive) {
  const reading = readTheirMove(game, ply, engineView);
  if (!reading) return null;
  const { say, lines, base, last, trap, flaw, plan, better } = reading;
  const before = positionAt(game.fen0, game.moves.slice(0, ply));
  const what = { key: 'what', title: 'What are they up to?', html: paragraphs(...say), lines };
  const planTitle = reading.kind === 'deep' ? 'Where is it going?' : TAB_TITLES.next;
  return {
    tone: 'calm',
    title: movedWords(opponentOf(game).name, before, game.moves[ply]),
    pos: base,
    tabs: [
      isLive ? what : { ...what, base, last },
      trap && { key: 'trap', title: 'If I take it?', story: trap, last },
      flaw && { key: 'flaw', title: 'What did they miss?', story: flaw, last },
      plan && { key: 'plan', title: planTitle, story: plan, last },
      better && { key: 'better', title: 'What was better?', story: better },
    ].filter(Boolean),
    buttons: [],
    mind: reading,
  };
}

/**
 * Something of theirs looks free but the engine doesn't take it. Returns the tempting capture, or null. It still has to be
 * checked with a search of its own before the coach says a word about it.
 */
export function baitCheck(before, after, analysis) {
  if (!analysis || !analysis.move || after.inCheck()) return null;
  const them = after.turn ^ 1;
  const already = dangers(before, them);
  const isNew = square => !already.includes(square) || before.board[square] !== after.board[square];
  const [best] = dangers(after, them)
    .filter(isNew)
    .flatMap(square => capturesOn(after, square))
    .map(move => ({ move, gain: chess.captureGain(after, chess.moveFrom(move), chess.moveTo(move), false) }))
    .sort((a, b) => b.gain - a.gain);
  if (!best || best.gain < 100) return null;
  const isSuggested = chess.moveTo(best.move) === chess.moveTo(after.fromUci(analysis.move));
  return isSuggested ? null : after.uci(best.move);
}
