// Typed questions about moves that have already been played. This works out which one you mean; the answers are in past.js
// and left_to_take.js.

import * as chess from '../engine/index.js';
import { playedWords, positionsSoFar, yourRecords } from './game_so_far.js';
import { leftToTake, needForLeft, outOfReach, whyLeft } from './left_to_take.js';
import { aboutYourMove, findPast, findSacrifice, howYouLost, wasItAMistake, whyThen, worstSoFar } from './past.js';
import { dangers, piecesOf } from './position.js';
import { moveDescribed, piecesIn } from './read_text.js';
import { whatIsHanging } from './threats.js';
import { whatToTakeQuestion } from './what_to_take.js';

// Leaving a piece to be taken, in the words people use for it.
const LEAVING =
  /\b(?:leav\w*|left|let(?:ting)?|giv\w*|gave|gift\w*|hang\w*|hung|sacrific\w*|sac|offer\w*|abandon\w*|forg[eo]t\w*|ignor\w*|blunder\w*|donat\w*|undefended|unprotected|unguarded)\b|\b(?:not|n'?t|never) (?:\w+ )?(?:move|save|protect|defend|guard|retreat|rescue|get|run)\b|\b(?:to be|being|be|get|getting|got) (?:taken|captured|eaten|killed)\b|\bfor free\b|\bfree\b/;

const JUDGING =
  /\b(?:mistakes?|blunder\w*|slip|wrong|bad|good|mess(?:ed)? up|best|better|okay|ok|right|terrible|great|fine|dumb|stupid)\b/;

const ASKING_WHY = /\bwhy\b|\bhow come\b|\breason\b|\bpoint of\b|\bwhat made\b|\bhow (?:could|did)\b/;

/**
 * @param {TypedQuestion} typed
 * @return {?Question}
 */
export function askAboutPast(typed) {
  if (!typed.context.moves.length) return null;
  if (typed.says(/\bwhat if\b|\bwhat happens\b|\bif (?:i|they|it|he|she)\b|\bshould\b/)) return null;
  return (
    askHowYouLost(typed) ||
    askAboutYourMoves(typed) ||
    askWhatTheyLeft(typed) ||
    askIfTheySlipped(typed) ||
    askWhyThen(typed)
  );
}

/** "How did I lose my knight?" */
function askHowYouLost(typed) {
  const [piece] = piecesIn(typed.words);
  const isAboutLosing =
    typed.says(/\b(?:los[et]|lost|gone|go|went|taken|captured|disappear\w*|happened to)\b/) &&
    typed.says(/\b(?:how|why|when|where|what)\b/);
  const isYours = typed.owner === 'me' || (typed.says(/\bi\b/) && typed.says(/\b(?:los[et]|lost)\b/));
  const hasHappened =
    typed.says(/\b(?:did|have|has|was|went|gone|happened|lost)\b/) &&
    !typed.says(/\b(?:do|will|would|can|could) i\b|\blosing\b|n'?t\b|\bnot\b/);
  if (!piece || !isAboutLosing || !isYours || !hasHappened) return null;
  return typed.about([], () => howYouLost(typed.context, piece.type));
}

/** "Was my last move good?", "Where did I go wrong?" */
function askAboutYourMoves(typed) {
  const { context, words, owner } = typed;
  if (
    typed.says(
      /\bwhere did i\b|\bwhat did i do wrong\b|\b(?:my|i).*\b(?:biggest|worst|main)\b.*\b(?:mistake|blunder|move)\b|\b(?:what|which).*\bmy\b.*\b(?:mistakes?|blunders?)\b/,
    )
  ) {
    return typed.about([], () => worstSoFar(context));
  }
  const records = yourRecords(context);
  if (!records.length || typed.isAboutThem || !typed.says(JUDGING) || !typed.says(/\b(?:was|were|did|have)\b/)) {
    return null;
  }
  const described = moveDescribed(words);
  const isSacrifice = typed.says(/\bsac/);
  const ply =
    isSacrifice && described.mover
      ? findSacrifice(context, described.mover)
      : findPast(context, described, context.side);
  const { mover, target, to, isCastling } = described;
  const namesMove = isSacrifice || to !== null || target || isCastling || (mover && owner !== 'they');
  let record = namesMove ? records.find(other => other.ply === ply) : null;
  if (!record && typed.says(/\bmy\b.*\bmove\b|\bdid i\b|\bhave i\b/)) record = records[records.length - 1];
  return record ? typed.about([], () => aboutYourMove(context, record)) : null;
}

/** "Why did they leave their bishop to be taken?", "Is that knight free?", "Is it a trap?" */
function askWhatTheyLeft(typed) {
  const { context, words } = typed;
  const asksWhy = typed.says(ASKING_WHY);
  const isTrap = typed.says(/\b(?:trap|bait|trick)\b/);
  if (!isAboutLeaving(typed, asksWhy, isTrap)) return null;

  const pieces = piecesIn(words);
  const verb = LEAVING.exec(words);
  const afterVerb = verb && pieces.find(({ index }) => index > verb.index);
  const type = pieces.length ? (afterVerb || pieces[pieces.length - 1]).type : null;
  const { to: square } = moveDescribed(words);
  if (isAboutMoving(typed, square) || isAboutYourPiece(typed, type)) return null;

  const isNamed = type !== null || square !== null;
  let left = leftToTake(context, type, square);
  if (!isNamed && left && !isRecent(context, left)) left = null;
  if (left) {
    let ask = asksWhy || typed.says(/\b(?:did|would)\b/) ? 'why' : 'free';
    if (isTrap) ask = 'trap';
    return typed.about(needForLeft(context, left), results => whyLeft(context, left, results, ask));
  }
  if (type === null && typed.says(/\b(?:anything|something|what)\b/)) {
    return typed.about([], () => whatIsHanging(context));
  }
  if (isTrap) return null;
  if (type !== null) return typed.about([], () => outOfReach(context, type, square));
  return typed.says(/\bfree\b|\bgiv|\bgift/) ? whatToTakeQuestion(typed) : null;
}

function isAboutLeaving(typed, asksWhy, isTrap) {
  const isTheirPiece = typed.owner !== 'me' || typed.says(/\b(?:give|gave|giving|let|letting|left|leave)\b.*\bme\b/);
  const isAboutWhatYouDo = typed.says(/\b(?:did|do|have|had|am|was|will|would|must) i\b/);
  const isSomethingElse = typed.says(
    /\bcastl|\bhow many\b|\bhave\b.*\bleft\b|\bgiv\w* (?:me )?(?:a |the )?check\b|\bcheckmate\b|\bfree (?:my|up)\b|\bwhich\b|\bdid(?:n'?t| not)\b.*\btake my\b/,
  );
  const isQuestion = typed.isAboutThem || asksWhy || typed.says(/\b(?:is|are|was|can|so|really)\b/);
  return (isTrap || (typed.says(LEAVING) && isQuestion)) && isTheirPiece && !isAboutWhatYouDo && !isSomethingElse;
}

/** "Why didn't they move the queen to h4" is about a move, not about a piece left behind. */
function isAboutMoving(typed, square) {
  const { pos, side } = typed.context;
  if (square === null || piecesOf(pos, side ^ 1).includes(square)) return false;
  return typed.says(/\bmoved?\b|\bplay\w*\b/);
}

/** Nobody's piece was named, and yours is the one in danger: then it's about yours. */
function isAboutYourPiece({ context, owner, isAboutThem }, type) {
  if (owner || isAboutThem || type === null) return false;
  const { pos, side } = context;
  const isInDanger = who => dangers(pos, who).some(square => chess.typeAt(pos, square) === type);
  return isInDanger(side) && !isInDanger(side ^ 1);
}

/** What they left is still there, or it's what you took with your last move. */
function isRecent({ moves }, { ply, square }) {
  const movesAgo = moves.length - 1 - ply;
  return movesAgo === 0 || (movesAgo === 2 && moves[ply + 1].slice(2, 4) === chess.squareName(square));
}

/** "Was that a mistake?", "Did they blunder?" */
function askIfTheySlipped(typed) {
  const { context, words, owner } = typed;
  const { moves, side } = context;
  const isAboutThat =
    typed.says(/\b(?:was|did)\b|\bthat a (?:mistake|blunder)\b/) &&
    typed.says(/\b(?:that|they|he|she|it|their|last|this)\b/);
  const isTheirs = !typed.says(/\bi\b/) && owner !== 'me' && positionsSoFar(context)[moves.length - 1].turn !== side;
  const namesMove = piecesIn(words).length || moveDescribed(words).to !== null;
  return typed.says(JUDGING) && isAboutThat && isTheirs && !namesMove ? wasItAMistake(typed) : null;
}

/** "Why did they take my knight?", a few moves ago */
function askWhyThen(typed) {
  const { context, words, owner, isAboutThem } = typed;
  if (!isAboutThem || typed.says(/\bi\b|n'?t\b|\bnot\b|\binstead\b|\bwould\b|\bcan\b/) || !typed.says(ASKING_WHY)) {
    return null;
  }
  const described = moveDescribed(words);
  const { mover, target, isCapture, isCastling, to } = described;
  const isMoving =
    isCapture || isCastling || typed.says(/\b(?:mov\w*|play\w*|put|br(?:ing|ought)|push\w*|go|went|retreat\w*)\b/);
  const isClear = isCastling || target || to !== null;
  if (!isMoving || !(isClear || (mover && owner !== 'me'))) return null;

  const last = context.moves.length - 1;
  const ply = findPast(context, described, context.side ^ 1);
  if (ply >= 0) return (ply === last && typed.ready('mind')) || whyThen(typed, ply);
  return isClear
    ? typed.say(`I can't find that move in this game. Their last move was ${playedWords(context, last)}.`)
    : null;
}
