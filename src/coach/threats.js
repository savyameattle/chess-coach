// "Are they threatening anything?" and "What do they want?"

import * as chess from '../engine/index.js';
import { ifYouPass } from './danger.js';
import { positionAfter } from './lines.js';
import { mostInDanger, needForSafety, pieceSafety } from './one_piece.js';
import { dangers, hanging, realAttackers, valueAt } from './position.js';
import { yourLoss } from './results.js';
import { mateIn } from './score.js';
import { lossStory } from './stories.js';
import { comesNext } from './what_next.js';
import { andList, moveWords, ownedPiece, paragraphs, pieceOn, uncapitalise } from './words.js';

/** @return {Question} */
export const threatQuestion = typed =>
  typed.about(needForSafety(typed.context, mostInDanger(typed.context)), ([result]) =>
    anyThreat(typed.context, result, typed.yesMeans),
  );

function anyThreat(context, result, yesMeans) {
  const square = mostInDanger(context);
  if (square !== undefined && !isWorseThanLosingAPiece(context.analysis)) {
    return pieceSafety(context, square, result, yesMeans);
  }
  const threat = findThreat(context);
  const [bad, fine] = yesMeans === 'safe' ? ['No.', 'Yes.'] : ['Yes.', 'No.'];
  if (threat) return { html: paragraphs(`${bad} ${threat.text}`), story: threat.story };
  return {
    html: paragraphs(`${fine} Nothing of yours can be taken for free, and I found no threat a few moves ahead.`),
  };
}

/** Checkmate or a new queen is on the way. That matters more than a piece they could take. */
function isWorseThanLosingAPiece({ threat }) {
  if (!threat) return false;
  const [firstMove = ''] = threat.pv || [];
  return mateIn(threat.score) > 0 || firstMove.length === 5; // the fifth letter is the new piece: "e7e8q"
}

/** What would happen if you did nothing: { text, isMate, story }, or null if that's nothing bad. */
function findThreat({ pos, side, analysis }) {
  const { threat } = analysis;
  if (!threat || !threat.pv || !threat.pv.length || pos.inCheck()) return null;
  const passed = ifYouPass(pos);
  const loss = lossStory(passed, threat.pv, side);
  const story = loss && { ...loss, base: passed, kind: 'threat' };
  if (mateIn(threat.score) > 0) {
    const isShown = loss && loss.mate; // a long one doesn't fit in the story
    const text = isShown ? "They're threatening checkmate." : "They're threatening to force checkmate.";
    return { text, isMate: true, story };
  }
  if (!loss || loss.mate || loss.net >= 0 || threat.score <= 60 - analysis.score) return null;
  const cost = yourLoss(loss.result)
    .replace(/^you (lose|only get)/, "you'd $1")
    .replace(/^they get/, "they'd get");
  return { text: `If you did nothing, ${cost}`, isMate: false, story };
}

/** "Can they checkmate me?" */
export function canTheyMate(context) {
  const threat = findThreat(context);
  if (threat && threat.isMate) return { html: paragraphs(`Yes. ${threat.text}`), story: threat.story };
  if (mateIn(context.analysis.score) < 0) {
    return { html: paragraphs("Yes. If they play it right, you can't stop it for good.") };
  }
  return { html: paragraphs("No. I looked a few moves ahead, and they can't force checkmate.") };
}

/** What they'd do if it were their move now, and what their best answer to the suggestion is. */
export function theirPlan(context) {
  const { pos, side, analysis } = context;
  const next = comesNext(context);
  const targets = pos.inCheck() || isWorseThanLosingAPiece(analysis) ? [] : whatTheyWantToTake(pos, side);
  const threat = targets.length ? null : findThreat(context);
  const take = ({ sq, by }) => `take your ${pieceOn(pos, sq)} with their ${pieceOn(pos, by)}`;
  let want = "They aren't threatening anything right now.";
  if (threat) want = threat.isMate ? threat.text : `They have a threat. ${threat.text}`;
  if (targets.length) want = `They want to ${targets.map(take).join(', or ')}.`;
  if (pos.inCheck()) want = "They're attacking your king, so you have to deal with that first.";
  const best =
    `Your best move is <b>${uncapitalise(moveWords(pos, pos.fromUci(analysis.move)))}</b>.` +
    (mateIn(analysis.score) < 0 ? " You can't stop it for good, but this holds out the longest." : '');
  return {
    ...next,
    html: paragraphs(want, best) + next.html,
    story: threat && threat.story ? threat.story : next.story,
    lines: targets.map(({ sq, by }) => ({ from: by, to: sq, who: 'they' })),
    marks: targets.map(({ sq }) => [sq, 'r']),
  };
}

/** Up to two of your pieces they can win, as { sq, by }. */
function whatTheyWantToTake(pos, side) {
  const first = hanging(pos, side);
  if (first) return [first, hanging(pos, side, first.sq)].filter(Boolean);
  return dangers(pos, side)
    .slice(0, 1)
    .map(sq => ({ sq, by: realAttackers(pos, sq, side ^ 1)[0] }));
}

/** Everything that can be taken for free, theirs and yours. */
export function whatIsHanging({ pos, side }) {
  const mostValuable = owner =>
    dangers(pos, owner)
      .sort((a, b) => valueAt(pos, b) - valueAt(pos, a))
      .slice(0, 3);
  const theirs = pos.inCheck() ? [] : mostValuable(side ^ 1);
  const yours = mostValuable(side);
  const names = squares => andList(squares.map(square => ownedPiece(pos, square, side)));
  return {
    html: paragraphs(
      theirs.length ? `You can win ${names(theirs)}.` : 'Nothing of theirs can be taken for free.',
      yours.length ? `They could win ${names(yours)}.` : 'Nothing of yours can be taken for free.',
    ),
    marks: [...theirs.map(square => [square, 'g']), ...yours.map(square => [square, 'r'])],
  };
}

/** Their safest check after the suggested move, as text. '' if there is none, null if the game is over by then. */
export function theirCheck({ pos, analysis }) {
  const after = positionAfter(pos, [analysis.move]);
  const replies = after.legal();
  if (!replies.length) return null;
  const checks = replies
    .map(move => ({ move, result: positionAfter(after, [after.uci(move)]) }))
    .filter(({ result }) => result.inCheck())
    .map(({ move, result }) => ({ uci: after.uci(move), risk: chess.threatOn(result, chess.moveTo(move)) }))
    .sort((a, b) => a.risk - b.risk);
  return checks.length ? checks[0].uci : '';
}
