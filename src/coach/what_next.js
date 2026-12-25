// "What happens after that?" and "What if they play this?"

import * as chess from '../engine/index.js';
import { ifYouPass } from './danger.js';
import { facts } from './facts.js';
import { positionAfter } from './lines.js';
import { theirNote } from './notes.js';
import { CLOSE_ENOUGH } from './position.js';
import { wouldBe } from './results.js';
import { mateIn } from './score.js';
import { isWin, story } from './stories.js';
import { afterTake, takeBackQuestion } from './taking.js';
import { capitalise, moveWords, paragraphs, uncapitalise } from './words.js';

/**
 * What happens after the suggested move. `isInstead` is true if you had just asked about another reply of theirs.
 * @return {Answer} Its `wins` holds the result if the moves win something.
 */
export function comesNext(context, isInstead) {
  const { pos, analysis } = context;
  const line = analysis.pv || [analysis.move];
  const bestMove = pos.fromUci(analysis.move);
  const { acted, wins } = actOutBest(context, line, bestMove);
  return {
    html: paragraphs(nextMovesText(pos, line, acted, wins, isInstead)),
    wins,
    story: acted.steps.length > 1 ? { ...acted, base: pos, kind: 'good' } : null,
    lines: [{ from: chess.moveFrom(bestMove), to: chess.moveTo(bestMove), who: 'you' }],
  };
}

/** The best line as a story. `wins` is its result if it wins something, or ''. */
function actOutBest({ pos, side, analysis }, line, bestMove) {
  const win = story(pos, line.slice(0, 8), { you: side, want: 'win', max: 7 });
  // A pawn picked up at the end of a long line, that the score doesn't count on, isn't something to promise.
  const lead = 100 * (chess.material(pos, side) - chess.material(pos, side ^ 1));
  const isUnsure = !win.mate && win.net === 1 && !chess.isCapture(bestMove) && analysis.score < lead + 50;
  if (isWin(win) && !isUnsure) return { acted: win, wins: win.result };
  // A few moves are enough. Where a long line happens to stop isn't what the move leads to.
  return { acted: story(pos, line.slice(0, 8), { you: side, want: 'show' }), wins: '' };
}

function nextMovesText(pos, line, acted, wins, isInstead) {
  const after = positionAfter(pos, line.slice(0, 1));
  const reply = line[1] ? after.fromUci(line[1]) : 0;
  if (!reply) {
    if (after.legal().length) return "It's hard to say. It depends on what they do.";
    return after.inCheck() ? "That's checkmate, so the game is over." : "That's a draw: they can't move.";
  }
  const [why] = theirNote(after, reply);
  const reason = why ? `, because ${why.replace(/^it's/, 'it is')}` : '';
  const say = [
    `${isInstead ? 'Then their best move is' : 'Their best answer is'} ${uncapitalise(moveWords(after, reply))}${reason}.`,
  ];
  const afterReply = positionAfter(after, [line[1]]);
  const answer = line[2] ? afterReply.fromUci(line[2]) : 0;
  if (answer) say.push(`After that you play ${withFirstFact(afterReply, answer)}.`);
  if (wins) {
    const isFar = acted.mate && acted.steps.length > 3;
    say.push(isFar ? wins.replace(/^That's checkmate\. You win\.$/, 'From there you force checkmate.') : wins);
  }
  return say.join(' ');
}

/** "knight takes pawn on e5: it attacks their queen on c6" */
function withFirstFact(pos, move) {
  const [first] = facts(pos, move);
  return uncapitalise(moveWords(pos, move)) + (first ? `: ${first.text}` : '');
}

/** The reply the engine expects from them, when it isn't the one you were worried about. */
export const insteadQuestion = (context, title) => ({
  key: 'instead',
  kind: 'next',
  title,
  weight: 80,
  need: [],
  make: () => comesNext(context, true),
});

/**
 * "What if they play this?"
 * @param {Object} context
 * @param {?Array<string>} movesBefore The suggested move if they'd play it after that, [] if they'd play it right now, or
 *     null to answer as if you had passed.
 * @param {string} uci Their move.
 * @param {Object} result What the engine found after it.
 * @return {Answer}
 */
export function ifThey(context, movesBefore, uci, result) {
  const { pos, side, analysis } = context;
  const origin = movesBefore ? pos : ifYouPass(pos);
  const before = movesBefore || [];
  let lead = before.length ? `Say you play ${uncapitalise(moveWords(pos, pos.fromUci(analysis.move)))} first. ` : '';
  if (!movesBefore) lead = 'If you do nothing about it: ';
  const start = positionAfter(origin, before);
  const move = start.fromUci(uci);
  const after = positionAfter(start, [uci]);
  const lines = [{ from: chess.moveFrom(move), to: chess.moveTo(move), who: 'they' }];
  if (!after.legal().length) {
    const end = after.inCheck() ? "That's checkmate, so you have to stop it." : "That's stalemate: a draw.";
    return { html: paragraphs(lead + end), lines };
  }

  const taking = chess.isCapture(move) ? afterTake(origin, before, uci, result, side) : null;
  if (taking && (taking.mate || taking.net >= 1 || result.score >= analysis.score - CLOSE_ENOUGH)) {
    let verdict = "That's fine for you.";
    if (taking.net >= 1) verdict = 'Taking it is bad for them.';
    if (taking.mate) verdict = 'Taking it is bad for them. You checkmate them.';
    const canAsk = taking.couldTakeBack && !taking.back;
    const question = canAsk ? takeBackQuestion(context, origin, [...before, uci], result.score, result.pv) : null;
    return {
      html: paragraphs(`${lead}${verdict} ${taking.text}`),
      story: taking.story,
      lines,
      more: question ? [question] : [],
    };
  }

  const cost = analysis.score - result.score;
  const line = [...before, uci, ...(result.pv || [])];
  let acted = story(origin, line, { you: side, want: cost > 60 ? 'lose' : 'win', max: 7 });
  if (!acted.mate && !acted.result) acted = story(origin, line, { you: side, want: 'show', max: before.length + 3 });
  const [why] = theirNote(start, move);
  return {
    html: paragraphs(
      `${lead}${howBadForYou(result.score, cost)} ${why ? `${capitalise(why)}. ` : ''}` +
        `Your best answer is ${withFirstFact(after, after.fromUci(result.pv[0]))}.`,
      wouldBe(acted.result),
    ),
    story: acted.steps.length > 1 ? { ...acted, base: origin, kind: cost > 60 ? 'threat' : 'good' } : null,
    lines,
  };
}

function howBadForYou(score, cost) {
  if (mateIn(score) < 0) return 'That would be serious: it leads to checkmate.';
  if (cost > 150) return 'That would hurt.';
  return cost < -60 ? 'That would be a mistake by them.' : "That's nothing to worry about.";
}
