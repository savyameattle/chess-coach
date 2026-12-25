// "Can I play this instead?" A straight answer about any move of yours, compared with the one the coach suggests.

import * as chess from '../engine/index.js';
import { factLine, facts } from './facts.js';
import { positionAfter } from './lines.js';
import { leftBehind } from './position.js';
import { buildRecord } from './record.js';
import { wouldBe, yourWin } from './results.js';
import { itIs, standing } from './score.js';
import { goodStory, isLoss, isWin, story } from './stories.js';
import { takeBackQuestion } from './taking.js';
import { comesNext } from './what_next.js';
import { capitalise, capitaliseInTag, moveWords, ownedPiece, paragraphs, pieceOn, uncapitalise } from './words.js';

/**
 * @param {Object} context
 * @param {string} uci The move you're asking about.
 * @param {Object} result What the engine found after it.
 * @return {Answer}
 */
export function whyNot(context, uci, result) {
  const { pos, side, analysis } = context;
  const move = pos.fromUci(uci);
  const after = positionAfter(pos, [uci]);
  const found = facts(pos, move);
  const does = found.length ? `${capitalise(factLine(found))}.` : '';
  const answer = (html, acted, more = []) => ({
    html,
    story: acted && acted.steps.length > 1 ? { kind: 'bad', ...acted, base: pos } : null,
    lines: [{ from: chess.moveFrom(move), to: chess.moveTo(move), who: 'you' }],
    more,
  });

  if (!after.legal().length) {
    return answer(
      paragraphs(
        after.inCheck()
          ? "Yes. That's checkmate. Play it."
          : "No. They'd have no legal move while not in check. That's stalemate, so the game would be a draw.",
      ),
    );
  }
  if (uci === analysis.move) {
    return answer(paragraphs(`Yes. That's the move I'd play. ${does}`), comesNext(context).story);
  }

  const record = buildRecord(context.fen0, context.moves, uci, analysis, result, {});
  const line = [uci, ...(record.refU || [])];
  if (['best', 'excellent', 'book'].includes(record.cls)) {
    const acted = { ...story(pos, line, { you: side, want: 'show', max: 4 }), kind: 'good' };
    return answer(paragraphs(`Yes, you can. ${asGoodAs(record, bestInBold(pos, analysis))} ${does}`.trim()), acted);
  }

  const game = { fen0: context.fen0, moves: context.moves };
  const scene = {
    pos,
    side,
    move,
    after,
    record,
    line,
    best: bestInBold(pos, analysis),
    chance: goodStory(game, record),
  };
  let acted = story(pos, line, { you: side, want: 'lose', max: 8 });
  if (!acted.mate && !acted.result) acted = story(pos, line, { you: side, want: 'show', max: 4 });
  const questions = takeBackQuestions(context, record, -result.score);
  if (record.cls === 'good') {
    const what = does ? `: ${uncapitalise(does)}` : '.';
    const html = paragraphs(`You can. It's a decent move${what}`, betterThan(scene));
    return answer(html, acted.result ? null : acted, questions);
  }
  return answer(slipVerdict(scene, acted), acted, record.flags.includes('missedMate') ? [] : questions);
}

const bestInBold = (pos, { move }) => `<b>${uncapitalise(moveWords(pos, pos.fromUci(move)))}</b>`;

function asGoodAs({ found, equal }, best) {
  if (found) return "It's even better than what I had in mind.";
  return equal ? `It's just as good as ${best}.` : `It's nearly as good as ${best}.`;
}

/** Why you shouldn't play a move that loses something or misses something, most serious reason first. */
function slipVerdict(scene, acted) {
  const { pos, side, move, record, line, best, chance } = scene;
  const why = whyTheyCan(scene);
  if (record.flags.includes('allowedMate') || (acted.mate && isLoss(acted))) {
    return paragraphs(`No. It lets them checkmate you. ${why}`);
  }
  if (isLoss(acted) && !isOnlyAPawn(scene, acted)) {
    return paragraphs(`No. ${wouldBe(acted.result)} ${why}`, betterThan(scene));
  }
  if (record.flags.includes('missedMate')) {
    return paragraphs(`It's not a bad move, but you have something much better: checkmate, starting with ${best}.`);
  }
  if (chance && isWin(chance)) {
    const win = story(pos, line, { you: side, want: 'win', max: 7 });
    const what =
      win.result && win.net > 0
        ? `It does win something: ${uncapitalise(wouldBe(win.result))}`
        : "It doesn't lose anything, but you'd miss a bigger chance.";
    // It wins as much, so this says what else is better about the other move.
    const isAsMuch = win.result && win.net >= chance.net;
    const reason = record.whyB ? `: ${record.whyB}` : '';
    const better = isAsMuch
      ? `${capitaliseInTag(best)} is still better, because of what comes after${reason}.`
      : betterThan(scene);
    return paragraphs(`${what} ${better}`);
  }
  const verdict = chess.isCapture(move) ? "You can, but it doesn't help you." : "It's not the best use of your turn.";
  const before = standing(record.sb);
  const afterwards = standing(record.sa);
  const change = before === afterwards ? '' : `Right now ${itIs(before)}. After that, ${itIs(afterwards)}. `;
  return paragraphs(`${verdict} ${why}`, change + betterThan(scene));
}

/** A pawn lost somewhere down a long line, while the score says you're no worse off: not a reason to say no. */
function isOnlyAPawn({ pos, side, after, record }, acted) {
  const reply = record.ref ? after.fromUci(record.ref) : 0;
  const lead = 100 * (chess.material(pos, side) - chess.material(pos, side ^ 1));
  return acted.net === -1 && !(reply && chess.isCapture(reply)) && record.sa > lead - 50;
}

/** What they answer, and why they can. */
function whyTheyCan({ pos, side, move, after, record }) {
  const reply = record.ref ? after.fromUci(record.ref) : 0;
  if (!reply) return '';
  const target = chess.moveTo(reply);
  if (target === chess.moveTo(move) && chess.isCapture(reply)) {
    const taker = capitalise(ownedPiece(after, chess.moveFrom(reply), side));
    return chess.isCapture(move) ? `${taker} protects it and takes back.` : `${taker} can take it there.`;
  }
  const check = positionAfter(after, [record.ref]).inCheck() ? ', with check' : '';
  const answer = `They answer with ${uncapitalise(moveWords(after, reply))}${check}.`;
  const left = leftBehind(pos, move, reply);
  if (!left) return answer;
  const job = left.kind === 'guard' ? 'needed where it is: it guards' : 'blocking their way to';
  const what = pos.board[target] ? ownedPiece(pos, target, side) : chess.squareName(target);
  return `Your ${pieceOn(pos, chess.moveFrom(move))} is ${job} ${what}. ${answer}`;
}

/** What the suggested move has over the one in the question, in one sentence. */
function betterThan({ record, best, chance }) {
  const name = capitaliseInTag(best);
  if (chance && chance.mate) return `${name} leads to checkmate.`;
  if (chance && isWin(chance)) return `${name} is better: ${yourWin(chance.result)}`;
  return `${name} is better${record.whyB ? `: ${record.whyB}` : ''}.`;
}

/** They take, and your hand goes to the take-back: a question about that, if it isn't the best answer. */
export function takeBackQuestions(context, record, score) {
  const { pos } = context;
  const [reply, answer] = record.refU || [];
  if (!reply || !answer || !chess.isCapture(positionAfter(pos, [record.uci]).fromUci(reply))) return [];
  if (answer.slice(2, 4) === reply.slice(2, 4)) return []; // taking back is the best answer
  const question = takeBackQuestion(context, pos, [record.uci, reply], score, record.refU.slice(1));
  return question ? [question] : [];
}
