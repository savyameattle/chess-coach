// Typed questions about a move: one they didn't play, one they could play, or one of yours.

import * as chess from '../engine/index.js';
import { ifYouPass } from './danger.js';
import { positionsSoFar } from './game_so_far.js';
import { positionAfter } from './lines.js';
import { notTaken, skippedMove, whyNotPlayed, whyNotTaken } from './not_taken.js';
import { piecesOf } from './position.js';
import { findMove, moveDescribed, TAKING } from './read_text.js';
import { cheapestTake } from './taking.js';
import { canTheyMate } from './threats.js';
import { ifThey, insteadQuestion } from './what_next.js';
import { whyNot } from './why_not.js';
import { HOW_IT_MOVES } from './word_questions.js';
import { moveWords, ownedPiece, paragraphs, pieceOn, typeName, uncapitalise } from './words.js';

/** @return {Question} "What if I play this?" `lead` goes in front of the answer. */
export const askAboutYourMove = (typed, { uci }, lead = '') =>
  typed.about([{ after: [uci] }], ([result]) => {
    const answer = whyNot(typed.context, uci, result);
    return lead ? { ...answer, html: answer.html.replace('<p>', `<p>${lead} `) } : answer;
  });

/** @return {Question} "What if they play this?", after the suggested move. */
export function ifTheyPlay(typed, uci) {
  const { context } = typed;
  const movesBefore = [context.analysis.move];
  return typed.about([{ after: [...movesBefore, uci] }], ([result]) => ifThey(context, movesBefore, uci, result));
}

/**
 * Their last move, or what they could have played instead of it.
 * @param {TypedQuestion} typed
 * @return {?Question}
 */
export function askAboutLastMove(typed) {
  const { context, isAboutThem, isAboutYou, text } = typed;
  const { moves, side } = context;
  const positions = positionsSoFar(context);
  const before = positions[moves.length - 1];
  const named = before && before.turn !== side ? findMove(before, text) : null;
  if (named && named.uci === moves[moves.length - 1] && typed.says(/\bwhy\b/) && !isAboutYou) {
    return typed.ready('mind');
  }

  const isPast =
    typed.says(/\b(?:did(?:n'?t)?|played?|moved|was|went|just|have)\b/) && !typed.says(/\bwhat if\b|\bcan(?:'?t)?\b/);
  const asksWhyNot = typed.says(/\bwhy\b.*(?:\bnot\b|n't\b|\binstead\b)/);
  if (isPast && asksWhyNot && !typed.says(/\bi\b/)) {
    if (named) {
      const skipped = skippedMove(before, named.move, 'asked');
      const answer = chess.isCapture(named.move) ? whyNotTaken : whyNotPlayed;
      return typed.about([{ before: 1, after: [named.uci] }], ([result]) => answer(context, skipped, result));
    }
    const skipped = notTaken(context);
    if (skipped) {
      return (
        typed.ready('didnt') ||
        typed.about([{ before: 1, after: [skipped.uci] }], ([result]) => whyNotTaken(context, skipped, result))
      );
    }
    const mind = typed.ready('mind');
    if (mind) return mind;
  }

  const isAboutTheirMove =
    typed.says(/\b(?:thinking|thought|up to|trap|bait)\b/) ||
    (isAboutThem && isPast && typed.says(/\bwhy\b|\bwhat\b/)) ||
    typed.says(/\bpoint of (?:that|this|it|their)\b/) ||
    // "Why did…" is never about the move you should play next.
    (typed.says(/\bwhy (?:did|didn'?t|has|had|was|were)\b/) && !typed.says(/\b(?:i|you)\b/)) ||
    (isAboutThem && typed.says(/\b(?:last|that) move\b/));
  return isAboutTheirMove ? typed.ready('mind') || typed.say("They haven't made a move yet.") : null;
}

/**
 * A move that could still be played, theirs or yours.
 * @param {TypedQuestion} typed
 * @return {?Question}
 */
export function askAboutNextMove(typed) {
  const { context, text, piece } = typed;
  const { pos } = context;
  const saysI = typed.says(/\bi\b/);
  const answer = askAboutTakeBack(typed) || askWhatIfThey(typed);
  if (answer) return answer;
  if (piece && typed.says(/\b(?:give up|giv\w+ away|sacrific\w*|throw\w*|lose|losing)\b/) && typed.ready('risk')) {
    return typed.ready('risk');
  }
  if (typed.isAboutThem && !saysI && typed.says(/\b(?:check)?mate\b/)) {
    return typed.about([], () => canTheyMate(context));
  }
  const yours = findMove(pos, text);
  if (yours) {
    const lead = yours.isSure ? '' : `That would be ${uncapitalise(moveWords(pos, yours.move))}.`;
    return askAboutYourMove(typed, yours, lead);
  }
  return (
    (!saysI && askAboutTheirMove(typed)) ||
    (typed.says(/\bcastl(?:e|ing)\b/) && typed.say(whyNotCastle(context))) ||
    askAboutIllegalMove(typed)
  );
}

/** "Do I just take it back?" */
function askAboutTakeBack(typed) {
  if (!typed.says(/\btakes? (?:it |that )?back\b|\brecapture\b/) || !typed.isAboutYou || typed.isAboutThem) return null;
  const risk = typed.ready('risk');
  const takeBack = risk && risk.make([]).more.find(({ kind }) => kind === 'back');
  return takeBack ? { ...takeBack, title: typed.title } : null;
}

/** "What if they take my rook?", "Can the bishop take my knight?" */
function askWhatIfThey(typed) {
  const { context, words, isAboutThem } = typed;
  const isWhatIf = typed.says(
    /\bwhat if\b|\bwhat happens\b|\bif\b|\bcan(?:'?t)?\b|\bcould(?:n'?t)?\b|\bwon'?t\b|\bwill\b|\bwouldn'?t\b|\bwhat about\b|\bbut\b|\bisn'?t\b/,
  );
  const taking = TAKING.exec(words);
  const takesYours = !!taking && /\b(?:my|mine)\b/.test(words.slice(taking.index));
  if (!isWhatIf || typed.says(/\bi\b/) || !(isAboutThem || takesYours)) return null;

  const named = askAboutTheirMove(typed);
  if (named) return named;
  if (!taking) {
    return typed.says(/\b(?:don'?t|doesn'?t|do not|ignore)\b/) ? insteadQuestion(context, typed.title) : null;
  }
  const { target, mover } = moveDescribed(words);
  if (target && (takesYours || !mover)) return typed.about([], () => theyCantTake(context, target));
  return askIfTheyTakeIt(typed);
}

/** A move of theirs that the words name, after the suggested move or else right now. */
function askAboutTheirMove(typed) {
  const { context, text } = typed;
  const { pos, analysis } = context;
  const reply = findMove(positionAfter(pos, [analysis.move]), text);
  if (reply) {
    const isRisk = analysis.risk && reply.uci === analysis.risk.take;
    return (isRisk && typed.ready('risk')) || ifTheyPlay(typed, reply.uci);
  }
  const now = pos.inCheck() ? null : findMove(ifYouPass(pos), text);
  if (!now) return null;
  return typed.about([{ pass: true, after: [now.uci] }], ([result]) => ifThey(context, null, now.uci, result));
}

/** "What if they take it?", with no piece named: the piece the suggestion moves. */
function askIfTheyTakeIt(typed) {
  const { pos, analysis } = typed.context;
  const best = pos.fromUci(analysis.move);
  const square = chess.moveTo(best);
  const after = positionAfter(pos, [analysis.move]);
  const take = cheapestTake(after, square);
  const risk = typed.ready('risk');
  if (risk) return risk;
  if (take) return ifTheyPlay(typed, after.uci(take));
  const why = `After ${uncapitalise(moveWords(pos, best))}, nothing of theirs reaches ${chess.squareName(square)}.`;
  return (
    typed.ready('left') ||
    typed.about([], () => ({ html: paragraphs(`They can't take it. ${why}`), marks: [[square, 'b']] }))
  );
}

function theyCantTake({ pos, side }, type) {
  const own = piecesOf(pos, side).filter(square => chess.typeAt(pos, square) === type);
  if (!own.length) return { html: paragraphs(`You don't have a ${typeName(type)} any more.`) };
  const which =
    own.length === 1
      ? `Nothing of theirs can take your ${pieceOn(pos, own[0])}`
      : `None of your ${typeName(type)}s can be taken`;
  return { html: paragraphs(`They can't. ${which} next move.`), marks: own.map(square => [square, 'b']) };
}

function whyNotCastle(context) {
  const { pos, side, moves } = context;
  const hasCastled = positionsSoFar(context).some(
    (before, ply) => ply < moves.length && before.turn === side && chess.isCastling(before.fromUci(moves[ply])),
  );
  if (hasCastled) {
    return "You've already castled. It tucked your king away in the corner and brought a rook toward the middle.";
  }
  if (!chess.canStillCastle(pos, side)) return "You can't castle any more. Your king or rook has already moved.";
  if (pos.inCheck()) return "You can't castle while you're in check.";
  return "You can't castle yet. The squares between your king and rook have to be empty, and your king can't cross a square they attack.";
}

/** "Can my rook go to h5?", when it can't. */
function askAboutIllegalMove(typed) {
  const { context, words, piece, square } = typed;
  const isAboutMove = (square !== null || typed.says(TAKING)) && typed.says(/\b(?:can|why|what if|should|to|takes?)\b/);
  const isAboutSafety = typed.says(/\b(?:safe|protected|danger|attack\w*|defended)\b/);
  if (!piece || !isAboutMove || isAboutSafety) return null;
  if (context.pos.inCheck()) {
    return typed.say("That isn't possible right now, because you're in check. You have to deal with that first.");
  }
  return typed.say(
    cantTake(context, moveDescribed(words)) || `No ${typeName(piece)} can do that right now. ${HOW_IT_MOVES[piece]}`,
  );
}

/** "Why not take the rook?", when nothing can. */
function cantTake({ pos, side }, { target, mover }) {
  if (!target || mover) return '';
  const theirs = piecesOf(pos, side ^ 1).filter(square => chess.typeAt(pos, square) === target);
  if (!theirs.length) return `They don't have a ${typeName(target)} any more.`;
  const which = theirs.length === 1 ? ownedPiece(pos, theirs[0], side) : `a ${typeName(target)} of theirs`;
  return `None of your pieces can take ${which} right now.`;
}
