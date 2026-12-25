// Typed questions that aren't about one move: is there a checkmate, what can I take, should I resign, how do I undo?
//
// Each rule says which words it answers. The first one that fits is used, so the order matters. To teach the coach a new
// question, add a rule here and a line to tests/typed_questions.js.

import * as chess from '../engine/index.js';
import { gamePlan } from './checklist.js';
import { capturesOn } from './lines.js';
import { askAboutYourMove, ifTheyPlay } from './move_questions.js';
import { attackersOrProtectors, canIMake, pinnedPieces, safetyQuestion, whereItCanGo } from './one_piece.js';
import { mobility, piecesOf, realAttackers } from './position.js';
import { findMove, TAKING } from './read_text.js';
import { itIs, mateIn, standing } from './score.js';
import { theirCheck, theirPlan, threatQuestion } from './threats.js';
import { comesNext } from './what_next.js';
import { whatToTakeQuestion } from './what_to_take.js';
import { whatToPlayQuestion, whyThisMove } from './why_this_move.js';
import { andList, capitalise, moveWords, oneOrMany, ownedPiece, paragraphs, pieceOn, uncapitalise } from './words.js';

/**
 * @typedef {Object} Rule
 * @property {Array<RegExp>} words All of these have to be in the question.
 * @property {RegExp=} not And this mustn't be.
 * @property {function(TypedQuestion): ?Question} answer Returns null to leave the question to the next rules.
 */

const bestWords = ({ context: { pos, analysis } }) => uncapitalise(moveWords(pos, pos.fromUci(analysis.move)));

/** @type {Array<Rule>} */
const RULES = [
  // Small talk
  {
    words: [
      /^ (?:ok(?:ay)?|thanks?|thank you|thx|ty|cool|nice|got it|great|good|makes sense|i see|ohh*|ah+)(?: (?:thanks?|thank you|got it|cool|makes sense))? $/,
    ],
    answer: typed => typed.say("Good. It's your move."),
  },
  {
    words: [/^ (?:hi|hello|hey|yo|sup) (?:there |coach )?$/],
    answer: typed => typed.say('Hello. Ask me about any move, or what to do next.'),
  },
  {
    words: [
      /\b(?:who|what) are you\b|\bare you (?:an? )?(?:ai|bot|human|real|robot|stockfish|chatgpt|gpt|computer|person)\b|\bhow do you (?:work|know)\b/,
    ],
    answer: typed =>
      typed.say(
        "I'm the coach in this app, and I'm not an AI. A chess program looks several moves ahead, and I put what it finds into words.",
      ),
  },

  // The game itself
  {
    words: [
      /\b(?:am i|which (?:side|colou?r)|what (?:side|colou?r)|who am i)\b.*(?:\b(?:white|black|playing|am i)\b|$)/,
      /\b(?:white|black|colou?r|side)\b/,
    ],
    answer: typed => typed.say(`You're ${typed.context.side ? 'Black' : 'White'}.`),
  },
  {
    words: [/\bwho(?:'s|se| is)? (?:turn|move) (?:is it|it is|now)?|\bwhose\b/],
    answer: typed => (typed.piece ? null : typed.say("It's your turn.")),
  },
  {
    words: [/\bwhat (?:move|turn)(?: number)? (?:is (?:it|this)|are we)/],
    answer: typed => typed.say(`It's move ${typed.context.pos.full}, and it's your turn.`),
  },
  {
    words: [
      /\bwhat are the rules\b|\bhow (?:do|to) (?:i |you )?play (?:chess)?\s*$|\bhow does (?:chess|this game) work\b/,
    ],
    answer: typed =>
      typed.say(
        'You win by checkmate: attacking their king so that it can\'t escape. You take turns, one move each. Ask me "how does a knight move" about any piece.',
      ),
  },
  {
    words: [
      /\b(?:get|become|getting) (?:better|good)\b|\bimprove (?:at|my chess|my game)?\b(?! my (?:knight|bishop|rook|queen|king|position))|\bhow (?:do|can) i (?:learn|practi[cs]e|train)\b/,
    ],
    answer: typed =>
      typed.piece
        ? null
        : typed.say(
            'Before each move, ask two things: what does their last move attack, and what can they take after mine? That stops most lost pieces.',
            'The Progress page shows what costs you most, and Learn has short exercises for it.',
          ),
  },

  // One piece or one square
  {
    words: [/\b(?:is|are) [a-h][1-8] (?:safe|ok|okay|protected|covered|defended|attacked|in danger|free)\b/],
    answer: typed =>
      typed.context.pos.board[typed.square] ? safetyQuestion(typed, typed.square) : isSquareSafe(typed),
  },
  {
    words: [
      /^ (?:so |but |and )?(?:can i|could i|should i|what if i|what happens if i|why not|why can'?t i|do i) (?:just |not )?(?:take|capture|grab|eat) (?:it|that|this|that piece|them)(?: now| back)? $/,
    ],
    answer: canITakeIt,
  },
  {
    words: [/\bpinn?(?:ed|s)\b/],
    not: /\bcan i\b|\bcould i\b/,
    answer: typed => typed.about([], () => pinnedPieces(typed.context, typed.piece, !!typed.yesMeans)),
  },
  {
    words: [/\b(?:can|could|do|is there|any|how do) (?:i |a |have |make )*.*\b(?:fork|pin|skewer)\b/],
    not: /\bthey\b|\bme\b/,
    answer: typed => {
      const [trick] = typed.words.match(/\b(?:fork|pin|skewer)\b/);
      return typed.about([], () => canIMake(typed.context, trick));
    },
  },
  {
    words: [
      /\b(?:what|what's|who|who's|which)\b/,
      /\b(?:attack\w*|protect\w*|defend\w*|guard\w*|threaten\w*|hit\w*|taking)\b/,
    ],
    not: /\bif\b/,
    answer: whatAttacksIt,
  },

  // What they are up to
  {
    words: [
      /\bwhat are they (?:attacking|threatening|going for)\b|\bam i (?:in (?:trouble|danger)|losing (?:anything|something))\b|\b(?:do|will|did) i lose (?:anything|something)\b|\bwhat can they (?:take|capture)\b|\bcan they take (?:anything|something)\b/,
    ],
    answer: threatQuestion,
  },
  {
    words: [/\bhow (?:do|can|should) i (?:stop|defend|prevent|avoid|deal with|block|get out|escape)\b/],
    answer: typed => (typed.piece ? null : typed.open('do') || threatQuestion(typed)),
  },
  {
    words: [/\bhow (?:do|can|should) i (?:attack|win something|make progress)\b|\bi want to (?:attack|win)\b/],
    answer: typed => (typed.piece ? null : whatToPlayQuestion(typed)),
  },
  {
    words: [
      /\b(?:plan\w*|goals?|aim\w*|ideas?|strategy|want\w*|trying|after|up to|going to|gonna|next move|threat\w*)\b/,
      /\b(?:they|their|them|he|she|his|her|opponent'?s?|enemy|the (?:bot|computer))\b/,
    ],
    not: /\bwhy\b|\bif\b|\bi\b|\bmy\b|\bme\b|\bwhat happens\b|\bdid\b|\bwas\b/,
    answer: typed => (typed.piece ? null : typed.about([], () => theirPlan(typed.context))),
  },
  {
    words: [/\b(?:their|opponent'?s|his|her) best (?:move|answer|reply|response)\b|\bwhat will they (?:do|play)\b/],
    answer: typed => typed.about([], () => comesNext(typed.context)),
  },

  // How the game is going
  {
    words: [
      /\b(?:position|this)\b.*\b(?:good|bad|ok(?:ay)?|fine)\b|\bhow bad\b|\bbad for me\b|\bgood for me\b|\bwho has (?:the )?(?:advantage|more)\b/,
    ],
    not: /\bmove\b/,
    answer: typed => typed.ready('score'),
  },
  {
    words: [/\bking\b.*\bsafe(?:r|ty)?\b/, /\bhow\b/],
    answer: typed => {
      const castling = findMove(typed.context.pos, 'castle');
      return castling ? askAboutYourMove(typed, castling, 'Castling does that.') : null;
    },
  },
  {
    words: [/\b(?:pawn|knight|bishop|rook|queen|king)\b.* or .*\b(?:pawn|knight|bishop|rook|queen|king)\b/, /\btake\b/],
    answer: whatToTakeQuestion,
  },

  // Doubts about the coach
  {
    words: [
      /\byour (?:suggestion|advice|move|idea)\b|\byou (?:said|told me) (?:something|to do)\b|\blast time you\b|\byou were wrong\b/,
    ],
    not: /\bwhy\b/,
    answer: areYouSure,
  },
  {
    words: [
      /\bare you sure\b|\b(?:that'?s|this is|you'?re|that is|you are) (?:wrong|not right|bad|incorrect|a (?:bad|terrible) move)\b|\breally\b(?! free)(?=.{0,3}$)|\bdoesn'?t (?:look|seem|make) (?:right|sense|good)\b/,
    ],
    answer: areYouSure,
  },
  {
    words: [
      /^ (?:explain|huh|what|wut|how|i (?:don'?t|do not) (?:get|understand)\b.*|what do you mean.*|(?:please )?explain (?:it|this|that|again|more|please).*|i'?m (?:confused|lost)) $/,
    ],
    answer: whatToPlayQuestion,
  },

  // The app
  {
    words: [/\b(?:undo|take (?:it|that|my move) back|go back a move)\b/],
    not: /\bthey\b/,
    answer: typed => typed.say('Press Undo, next to the board. It takes away your last move and their answer.'),
  },
  {
    words: [
      /\bhow (?:much|long)\b.*\btime\b|\btime (?:do i have|left)\b|\bmy clock\b|\bhow do i (?:add|change|turn).*\b(?:time|clock)\b/,
    ],
    answer: typed =>
      typed.say(
        "Your time is on the clock next to your name. If there's no clock, there's no limit. You can change it by pressing the clock.",
      ),
  },
  {
    words: [/\bresign\b|\bgive up\b(?! (?:my|the|a|their))|\bquit\b/],
    answer: shouldIResign,
  },
  {
    words: [/\bdraws?\b/],
    not: /\b(?:arrow|line|circle)s?\b/,
    answer: typed =>
      typed.say(
        "The game is still going. It's a draw if someone has no legal move without being in check, if the same position comes up three times, or if neither side has enough pieces left to checkmate.",
        "You can't agree a draw with these opponents, so play on or resign.",
      ),
  },
  {
    words: [/\barrows?\b/],
    answer: typed =>
      typed.say(
        'Press Arrows, next to the board, then drag between two squares. With a mouse you can also drag with the right button any time.',
      ),
  },
  {
    words: [/\bwhat(?:'s| is)?\b.*\bopening\b|\bname of\b.*\bopening\b|\bwhich opening\b/],
    not: /\bshould\b|\bplan\b/,
    answer: typed =>
      typed.say(`I don't know openings by name. I can tell you what to do in this one: ${bestWords(typed)}.`),
  },

  // What you can get
  {
    words: [/\b(?:check)?mate\b/],
    not: /\bthey\b|\bthem?\b.*\bme\b|\btheir (?:check)?mate\b|\bme\b|\bstalemate\b|\bwhat(?:'s| is| does)\b|\bstop\b|\bavoid\b/,
    answer: canICheckmate,
  },
  {
    words: [
      /\b(?:what|anything|something|which|any|who)\b.*\bi\b.*\b(?:take|capture|win|eat|grab)\b|\bcan i (?:take|capture|win) (?:anything|something|a piece|any)\b|\b(?:which|what|any)\b.*\b(?:their|of theirs|enemy|opponent)\b.*\b(?:undefended|unprotected|free|hanging|loose|weak)\b|\b(?:what's|anything|something) (?:free|hanging)\b/,
    ],
    not: /\bwhat if\b|\bhappens\b/,
    answer: typed => (typed.piece ? null : whatToTakeQuestion(typed)),
  },
  {
    words: [/\bif i (?:do nothing|ignore|pass|skip|don'?t)\b|\bif i leave\b/],
    answer: typed => typed.open('next') || threatQuestion(typed),
  },
  {
    words: [
      /\bwhat (?:do|does|are|is) (?:they|it|he|she|the (?:bot|computer|opponent)|black|white)\b.*\b(?:want|trying|after|up to|planning|doing)\b/,
    ],
    answer: typed => typed.ready('mind') || typed.ready('score'),
  },
  {
    words: [
      /\bthey\b.*\bcheck\b|\b(?:he|she|it|opponent|bot)\b.*\bchecks? me\b|\bget(?:ting)? checked\b/,
      /\bwhat if\b|\bcan\b|\bif\b|\bcould\b/,
    ],
    answer: canTheyCheck,
  },
  {
    words: [/\bhow many (?:points?|pieces?|pawns?)\b|\bpoints? (?:up|down|ahead|behind)\b|\bmaterial\b/],
    answer: typed => typed.ready('score'),
  },
  {
    words: [/\bhow (?:do|can|could) i win\b|\bhow to win\b/],
    answer: typed => {
      const { pos, side, analysis } = typed.context;
      const plan = mateIn(analysis.score) > 0 ? null : gamePlan(pos, side);
      return typed.about([], () => ({ ...whyThisMove(typed.context, true), plan }));
    },
  },
  {
    words: [/\b(?:worst|laziest|weakest|least active) piece\b/],
    answer: yourWorstPiece,
  },
  {
    words: [
      /\bwhere (?:can|should|could|do|would)\b|\bwhy can'?t (?:i move )?my\b|\bwhich \w+ should i move\b|\bwhat about my\b|\bcan (?:i move )?my \w+(?: even)? move\b|\bcan i move my\b|\bwhat (?:can|should|could) (?:i do with )?my\b|\bmy \w+ (?:is |looks |feels )?(?:stuck|bad|useless|doing)\b|\bhow do i use my\b|\bis my \w+ (?:good|bad|useful|useless|stuck)\b/,
    ],
    not: TAKING,
    answer: typed => {
      const { context, piece, owner, square } = typed;
      if (piece <= chess.PAWN || owner === 'they' || square !== null) return null;
      return typed.about([], () => whereItCanGo(context, piece));
    },
  },
];

/**
 * @param {TypedQuestion} typed
 * @return {?Question}
 */
export const askEveryday = typed => firstAnswer(RULES, typed);

/** Goes through the rules in order. */
export function firstAnswer(rules, typed) {
  for (const { words, not, answer } of rules) {
    if (!words.every(pattern => typed.says(pattern)) || (not && typed.says(not))) continue;
    const found = answer(typed);
    if (found) return found;
  }
  return null;
}

/** "Is d5 safe?", when the square is empty. */
function isSquareSafe(typed) {
  const { context, square } = typed;
  const { pos, side } = context;
  const name = chess.squareName(square);
  const attackers = realAttackers(pos, square, side ^ 1);
  const list = capitalise(andList(attackers.map(from => ownedPiece(pos, from, side))));
  return typed.about([], () => ({
    html: paragraphs(
      attackers.length
        ? `Careful there. ${list} ${oneOrMany(attackers.length, 'covers', 'cover')} ${name}.`
        : `Yes. Nothing of theirs covers ${name} right now.`,
    ),
    lines: attackers.map(from => ({ from, to: square, who: 'they' })),
    marks: [[square, 'b']],
  }));
}

/** "Can I take it?": whatever they just moved, or else anything. */
function canITakeIt(typed) {
  const { pos, moves, analysis } = typed.context;
  const square = moves.length ? chess.parseSquare(moves[moves.length - 1].slice(2, 4)) : -1;
  const gain = move => chess.captureGain(pos, chess.moveFrom(move), square, false);
  const [take] = capturesOn(pos, square).sort((a, b) => gain(b) - gain(a));
  if (!take) return whatToTakeQuestion(typed);
  const best = pos.fromUci(analysis.move);
  const move = chess.moveTo(best) === square ? best : take;
  return askAboutYourMove(typed, { move, uci: pos.uci(move) }, `That would be ${uncapitalise(moveWords(pos, move))}.`);
}

/** "What attacks my knight?", "Who is defending their queen?" */
function whatAttacksIt(typed) {
  const { context, piece } = typed;
  if (!piece) return null;
  const { pos, side } = context;
  const owner = typed.owner === 'they' ? side ^ 1 : side;
  const isAboutProtection = typed.says(/\b(?:protect|defend|guard)/);
  const count = square => realAttackers(pos, square, isAboutProtection ? owner : owner ^ 1).length;
  const [square] = piecesOf(pos, owner)
    .filter(at => chess.typeAt(pos, at) === piece && (typed.square === null || at === typed.square))
    .sort((a, b) => chess.threatOn(pos, b) - chess.threatOn(pos, a) || count(b) - count(a));
  if (square === undefined) return typed.sayNoSuchPiece(owner);
  return typed.about([], () => attackersOrProtectors(context, square, isAboutProtection));
}

function areYouSure(typed) {
  const { depth, score } = typed.context.analysis;
  const howFar = depth ? `about ${Math.max(2, Math.round(depth / 2))} moves` : 'several moves';
  return typed.say(
    `I looked ${howFar} ahead, and ${bestWords(typed)} came out best. After it, ${itIs(standing(score))}.`,
    'If you have another move in mind, type it here or press "Try a move", and I\'ll compare them.',
  );
}

function shouldIResign(typed) {
  const { score } = typed.context.analysis;
  if (score < -900) {
    return typed.say(
      "You're losing badly, so you could. But opponents at this level slip up, and playing on is good practice.",
    );
  }
  if (score < -250) return typed.say("No, play on. You're behind, but one mistake by them can turn it around.");
  return typed.say(`No. ${capitalise(itIs(standing(score)))}.`);
}

function canICheckmate(typed) {
  const movesToMate = mateIn(typed.context.analysis.score);
  if (movesToMate <= 0) {
    return typed.say(
      'Not yet. I found no way to force checkmate from here.',
      `The best move now is ${bestWords(typed)}.`,
    );
  }
  const when = movesToMate === 1 ? 'right now' : `in ${movesToMate} moves`;
  return typed.about([], () => {
    const answer = whyThisMove(typed.context, true);
    return { ...answer, html: answer.html.replace('<p>', `<p>Yes, ${when}. `) };
  });
}

function canTheyCheck(typed) {
  if (typed.context.pos.inCheck()) return null;
  const check = theirCheck(typed.context);
  if (check) return ifTheyPlay(typed, check);
  return check === '' ? typed.say(`They can't. After ${bestWords(typed)}, none of their pieces can give check.`) : null;
}

function yourWorstPiece(typed) {
  const { pos, side } = typed.context;
  const [square] = piecesOf(pos, side)
    .filter(at => ![chess.PAWN, chess.KING].includes(chess.typeAt(pos, at)))
    .sort((a, b) => mobility(pos, a) - mobility(pos, b));
  if (square === undefined) return null;
  const count = mobility(pos, square);
  return typed.say(
    `Your ${pieceOn(pos, square)}. It can only reach ${count} ${oneOrMany(count, 'square', 'squares')} from there.`,
    'Look for a way to give it more room.',
  );
}
