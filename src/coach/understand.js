// Typed questions. This works out what you mean from the words and the board, and hands it to the files with the answers.
// There is no AI behind it and nothing leaves the page. When it can't tell what you mean, it says so.

import * as chess from '../engine/index.js';
import { gamePlan } from './checklist.js';
import { askEveryday, firstAnswer } from './everyday_questions.js';
import { askAboutLastMove, askAboutNextMove } from './move_questions.js';
import { mostInDanger, pieceSafety, safetyQuestion } from './one_piece.js';
import { askAboutPast } from './past_questions.js';
import { piecesOf, realAttackers } from './position.js';
import { threatQuestion, whatIsHanging } from './threats.js';
import { TypedQuestion } from './typed_question.js';
import { comesNext } from './what_next.js';
import { whatToPlayQuestion, whyThisMove } from './why_this_move.js';
import { askAboutWords } from './word_questions.js';

/**
 * @param {string} text
 * @param {Context} context
 * @param {?Message} message What the coach has on screen.
 * @return {?Question|{opens: string}} `opens` is the key of something already on screen that answers it. null if it isn't clear
 *     what the question means.
 */
export function understand(text, context, message) {
  const typed = new TypedQuestion(text, context, message);
  if (typed.says(/\bwhat(?:'s| is)? (?:is )?hanging $/)) return typed.about([], () => whatIsHanging(context));
  return (
    askAboutWords(typed) ||
    askAboutPast(typed) ||
    askEveryday(typed) ||
    askAboutLastMove(typed) ||
    askAboutNextMove(typed) ||
    askAboutPiece(typed) ||
    firstAnswer(GENERAL_RULES, typed)
  );
}

/** "Is my knight safe?", "How do I save my rook?" */
function askAboutPiece(typed) {
  const { context, piece, square, isAboutThem } = typed;
  const { pos, side } = context;
  const all = owner =>
    piecesOf(pos, owner).filter(at => chess.typeAt(pos, at) === piece && (square === null || at === square));

  if (!isAboutThem && typed.says(/\b(?:save|rescue|protect|defend)\b/)) {
    const own = all(side);
    const isInDanger = piece
      ? own.some(at => chess.threatOn(pos, at) >= 100)
      : typed.says(/\b(?:it|that)\b/) && mostInDanger(context) !== undefined;
    if (isInDanger) return typed.open('do') || whatToPlayQuestion(typed);
    if (own.length) {
      const count = at => realAttackers(pos, at, side ^ 1).length;
      const [mostAttacked] = own.sort((a, b) => count(b) - count(a));
      return typed.about([], () => {
        const answer = pieceSafety(context, mostAttacked);
        return { ...answer, html: answer.html.replace('<p>', "<p>It doesn't need saving right now. ") };
      });
    }
  }

  const isAboutSafety = typed.says(
    /\b(?:safe|protected|danger|attack\w*|defended|hanging|free|lose|losing|taken|captured|unprotected|undefended)\b/,
  );
  if (!piece || !isAboutSafety) return null;
  const owner = typed.owner === 'they' || (!typed.owner && !all(side).length) ? side ^ 1 : side;
  const [mostAtRisk] = all(owner).sort((a, b) => chess.threatOn(pos, b) - chess.threatOn(pos, a));
  if (mostAtRisk !== undefined) return safetyQuestion(typed, mostAtRisk);
  return typed.sayNoSuchPiece(owner);
}

/** What's left when the words don't name a move or a piece. See everyday_questions.js for how rules work. */
const GENERAL_RULES = [
  {
    words: [/\b(?:winning|losing|ahead|behind|who'?s|better|worse|score|doing|even|chance)\b/],
    not: /\bbetter move\b|\bbest\b/,
    answer: typed => typed.ready('score'),
  },
  {
    words: [/\b(?:plan\w*|strategy|goals?|aims?|long term)\b/],
    answer: typed =>
      typed.open('big') || typed.about([], () => ({ html: '', plan: gamePlan(typed.context.pos, typed.context.side) })),
  },
  {
    words: [/\b(?:threat\w*|danger\w*|watch out|worried|scared|ignore)\b/],
    answer: typed => typed.open('next') || threatQuestion(typed),
  },
  {
    words: [/\b(?:after|then|next|continue|follow|happens)\b/],
    not: /\bwhat(?:'s| is)? next\b|\bwhat now\b|\b(?:should|can|could|do|would|shall|must) (?:i|we)\b|\bto do\b|\bto play\b|\bnext move\b/,
    answer: typed => typed.about([], () => comesNext(typed.context)),
  },
  {
    words: [/\bwhy\b/],
    answer: typed => (typed.isAboutThem && typed.ready('mind')) || typed.about([], () => whyThisMove(typed.context)),
  },
  {
    words: [
      /\b(?:best|should|help|hint|stuck|idea|suggest\w*|recommend\w*|clue|tip)\b|\bwhat (?:now|next|to do|to play|(?:do|can|could|would) (?:i|you) (?:do|play|move))\b|\b(?:good|next|better|my|a|which|what) move\b|\bnow what\b/,
    ],
    answer: whatShouldIPlay,
  },
];

function whatShouldIPlay(typed) {
  const { context, piece } = typed;
  if (!piece || !typed.says(/\bshould i\b/)) return whatToPlayQuestion(typed);
  // "Should I push a pawn?" wants a yes or a no first.
  const { pos, analysis } = context;
  const isBest = chess.typeAt(pos, chess.moveFrom(pos.fromUci(analysis.move))) === piece;
  return typed.about([], () => {
    const answer = whyThisMove(context, true);
    const verdict = isBest ? 'Yes.' : 'There is something better.';
    return { ...answer, html: answer.html.replace('<p>', `<p>${verdict} `) };
  });
}
