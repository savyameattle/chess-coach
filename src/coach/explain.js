// Explains a graded move: what it did, what it allowed or missed, and a tip for next time.

import * as chess from '../engine/index.js';
import { replyWords, wordsFor } from './notes.js';
import { mateIn, standing } from './score.js';
import { badStory, goodStory } from './stories.js';
import { motifSays } from './tricks.js';
import { capitalise, escapeHtml, TACTIC_NAMES, uncapitalise } from './words.js';

/** Returns { lines, tip } for the move in `record`: sentences with HTML in them. `tip` can be ''. */
export function explain(game, record) {
  const does = record.whyU ? `${escapeHtml(capitalise(record.whyU))}.` : '';
  if (record.cls === 'book') return { lines: [does || 'A standard opening move.'], tip: '' };
  if (record.only) return { lines: [`It was the only move you had. ${does}`.trim()], tip: '' };
  const best = escapeHtml(wordsFor(game, record, record.best));
  if (record.cls === 'best' || record.cls === 'excellent') return { lines: [praise(record, does, best)], tip: '' };
  if (record.cls === 'good') return explainGood(record, does, best);

  const bad = badStory(game, record);
  const reply = record.ref ? theyPlay(replyWords(game, record)) : '';
  const lines = [whatItCost(record, bad, reply), whatYouMissed(game, record, best)].filter(Boolean);
  if (lines.length) return { lines, tip: tipFor(record) };
  if (record.matRef <= -1 && bad && bad.result && bad.lost.some(type => type > chess.PAWN)) {
    return { lines: [bad.result + (bad.steps[0].cap ? startsWhen(reply) : '')], tip: tipFor(record) };
  }
  if (record.matRef <= -1 && (!bad || (bad.result && bad.lost.length === 1))) {
    const text = / takes your pawn/.test(reply)
      ? `That gives away a pawn: ${reply}, and you can't win it back.`
      : 'That gives away a pawn over the next few moves.';
    const isCareless = record.flags.includes('passive') || record.flags.includes('reckless');
    return { lines: [text], tip: isCareless ? TIPS.hung : tipFor(record) || TIPS.hung };
  }
  return { lines: explainPosition(game, record, does, best), tip: tipFor(record) };
}

function praise(record, does, best) {
  if (mateIn(record.sb) > 0 && mateIn(record.sa) > 0 && record.sa < record.sb) {
    return `You still force checkmate. <b>${capitalise(best)}</b> gets there faster.`;
  }
  const [trick] = record.mU;
  if (trick && (!does || /mate/.test(trick.type + trick.text))) return `${capitalise(motifSays(trick))}.`;
  if (does) return does;
  if (record.looseNow === 0) return 'Nothing of yours can be taken for free.';
  return record.cls === 'best' || record.equal
    ? "I couldn't find anything better."
    : "I couldn't find anything clearly better.";
}

function explainGood(record, does, best) {
  if (record.latePromo >= 0) {
    const pawn = `your pawn on ${chess.squareName(record.latePromo)}`;
    return { lines: [`It still works, but ${pawn} could have become a queen right away. (<b>${best}</b>)`], tip: '' };
  }
  const why = record.whyB && record.whyB !== record.whyU ? `, because ${escapeHtml(record.whyB)}` : '';
  const flag = ['scared', 'queenEarly', 'flankPawn', 'underdev'].find(name => record.flags.includes(name));
  return {
    lines: [`${does || 'Fine.'} Slightly better: <b>${best}</b>${why}.`],
    tip: flag ? GOOD_MOVE_TIPS[flag] : '',
  };
}

/** Turns "knight takes pawn on e5" into "their knight takes your pawn on e5". */
function theyPlay(words) {
  if (words === 'castling') return 'they castle';
  return `their ${words.replace(' takes ', ' takes your ').replace(' to ', ' goes to ')}`;
}

const startsWhen = reply => (reply ? ` It starts when ${reply}.` : '');

/** What went wrong on the board, or '' if nothing big did. */
function whatItCost(record, bad, reply) {
  const { flags, hang, matRef } = record;
  if (flags.includes('allowedMate')) return `That allows checkmate.${startsWhen(reply)}`;
  if (flags.includes('hung')) {
    const piece = `your ${hang.name} on ${chess.squareName(hang.sq)}`;
    if (hang.moved) return `That puts ${piece} where it can be taken for free.`;
    if (hang.already) return `${capitalise(piece)} was already under attack and is still not safe.`;
    return `That leaves ${piece} without enough protection.`;
  }
  if (flags.includes('allowedTactic')) {
    const [trick] = record.mR;
    return `That allows ${TACTIC_NAMES[trick.type]} for them: ${motifSays(trick, true)}.${startsWhen(reply)}`;
  }
  if (matRef > -2) return '';
  if (bad && bad.promo === 'they' && bad.steps.length === 1) return 'That lets their pawn become a queen.';
  if (bad && bad.result && bad.steps[0].cap) return bad.result + startsWhen(reply);
  if (bad && bad.result) {
    return `It looks fine at first, but ${uncapitalise(bad.result).slice(0, -1)} a few moves later.`;
  }
  return `That costs you about ${-matRef} points of pieces over the next few moves.${startsWhen(reply)}`;
}

/** The checkmate, trick or piece you could have had, or ''. */
function whatYouMissed(game, record, best) {
  const { flags } = record;
  if (flags.includes('missedMate')) {
    if (mateIn(record.sb) > 1) return `You could have forced checkmate here. It starts with <b>${best}</b>.`;
    const isStillWinning = mateIn(record.sa) > 0;
    return (
      `You could have checkmated right away with <b>${best}</b>.` +
      (isStillWinning ? " You're still winning, so look again next turn." : '')
    );
  }
  if (flags.includes('missedTactic')) {
    const [trick] = record.mB;
    return `You missed ${TACTIC_NAMES[trick.type]}: <b>${best}</b>. ${capitalise(motifSays(trick))}.`;
  }
  if (!flags.includes('missedWin')) return '';
  if (record.catB === 'recapture' && record.to !== record.bestTo) {
    return (
      `You didn't take back: ${record.bestIdea.replace(/^take back: /, '')}. ` +
      `<b>${capitalise(best)}</b> was the move.`
    );
  }
  const good = goodStory(game, record);
  if (good && /^You win/.test(good.result)) {
    return `${good.result.replace(/^You win/, 'You could have won').slice(0, -1)}, starting with <b>${best}</b>.`;
  }
  return `<b>${capitalise(best)}</b> was better${record.whyB ? `: ${escapeHtml(record.whyB)}` : ''}.`;
}

/** Nothing was lost or missed outright, so compare the two moves by what they do. */
function explainPosition(game, record, does, best) {
  const whyBetter = escapeHtml(record.whyB);
  if (record.cls === 'miss') {
    return [
      `Their last move was a mistake, and <b>${best}</b> would have made the most of it` +
        (whyBetter ? `: ${whyBetter}` : '') +
        '.',
    ];
  }

  const lines = [];
  if (record.loss >= 10) {
    const before = standing(record.sb);
    const after = standing(record.sa);
    if (before !== after) {
      const was =
        before === 'about even' ? 'it was about even' : before.replace("you're", 'you were').replace('have', 'had');
      lines.push(`Before this ${was}. After it, ${after === 'about even' ? "it's about even" : after}.`);
    }
    if (record.ref) {
      const losesPawn = record.matRef <= -1 ? ', and you lose a pawn along the way' : '';
      lines.push(`They can answer with ${replyWords(game, record)}${losesPawn}.`);
    }
  }

  if (does) {
    const better =
      whyBetter && record.whyB !== record.whyU
        ? `<b>${best}</b> mattered more: ${whyBetter}`
        : `<b>${best}</b> was stronger`;
    // After "They can answer with …", "it" would be their reply.
    lines.push(`${lines.length ? does.replace(/^It /, 'Your move ') : does} But ${better}.`);
    return lines;
  }
  const nothing = record.idle
    ? "This move doesn't attack anything, protect anything that needed it, or open a line. "
    : '';
  let better = `The position needed you to ${record.bestIdea}: <b>${best}</b>.`;
  if (whyBetter) {
    better = `<b>${capitalise(best)}</b> was better: ${whyBetter}.`;
  } else if (/^make a quiet/.test(record.bestIdea)) {
    better = `<b>${capitalise(best)}</b> was a little stronger.`;
  }
  lines.push(nothing + better);
  return lines;
}

const GOOD_MOVE_TIPS = {
  scared: '<b>No need to retreat.</b> Nothing was attacking that piece. Use the move to improve something.',
  queenEarly:
    '<b>Early queen moves</b> are risky: your opponent can bring pieces out while chasing it. Knights and bishops first.',
  flankPawn:
    '<b>Pawn moves on the side of the board</b> rarely help this early. Use the move for the centre or a new piece.',
  underdev: '<b>Develop first.</b> Each opening move should bring a new piece out or castle.',
};

// One tip for each flag, the most important first.
const TIPS = {
  allowedMate: '<b>Before each move,</b> look at every way they could put you in check next.',
  noTakeBack: "<b>When they take, look for the take-back first.</b> It's usually the most urgent thing on the board.",
  scared: '<b>Playing scared?</b> Nothing was attacking that piece, so pulling it back just lost time.',
  ignoredThreat: '<b>Look at their last move first.</b> Every time they move, ask: what does it attack now?',
  hung: '<b>Last look:</b> before you let go of a piece, look at every capture your opponent could make in reply.',
  reckless: '<b>Too fast.</b> Before attacking, count attackers and defenders, and bring one more piece in first.',
  underdev: '<b>Develop first.</b> In the opening, each move should bring a new piece out or castle.',
  queenEarly: '<b>Queen out too early.</b> Your opponent gains moves by attacking it. Knights and bishops first.',
  flankPawn: GOOD_MOVE_TIPS.flankPawn,
  kingWalk: '<b>Keep your king tucked away</b> until the endgame. Out in the open it becomes a target.',
  endgameKing:
    '<b>Endgame rule:</b> few pieces are left to check your king, so it can walk to the centre, take pawns and protect yours.',
  passive:
    '<b>Too passive.</b> When nothing is attacked, look for a move that attacks something, or moves a piece to where it reaches more squares.',
  deep: '<b>Look one move deeper:</b> after your move, list their checks, captures and threats, and your answer to each.',
};

function tipFor(record) {
  const { flags, catB, to, bestTo } = record;
  const didNotTakeBack = flags.includes('missedWin') && catB === 'recapture' && to !== bestTo;
  const key = Object.keys(TIPS).find(name => (name === 'noTakeBack' ? didNotTakeBack : flags.includes(name)));
  return key ? TIPS[key] : '';
}
