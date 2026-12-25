// Nothing is in danger and there is nothing to win: what is a good move for, and how would you find it yourself?

import * as chess from '../engine/index.js';
import { decoyPlan, lastKingPlan, passerPlan } from './endgame_plans.js';
import { factLine, facts, offersTrade } from './facts.js';
import { positionAfter } from './lines.js';
import { freedBy, INSTRUCTIVE, moveCategory } from './move_category.js';
import { CENTRE, CLOSE_ENOUGH, givesCheck, passedPawns, piecesOf, threatTargets } from './position.js';
import { stepOf } from './stories.js';
import { andList, capitalise, FILES, moveWords, nameAt, orList, pieceOn, takenPiece } from './words.js';

/**
 * @typedef {Object} Plan
 * @property {number} move
 * @property {string} title
 * @property {string} text The reason, in a sentence or two.
 * @property {string=} alsoFine Another move that does the same job.
 * @property {string} hint A few words to put next to the arrow.
 */

/** Returns the Plan behind the best move. There always is one, even if it's only "a small useful move". */
export function findPlan(pos, side, analysis, bestMove) {
  const plan = lastKingPlan(pos, side, analysis, bestMove) || everydayPlan(pos, side, analysis, bestMove);
  return {
    move: bestMove,
    title: titleFor(pos, side, bestMove, plan),
    text: plan.text,
    alsoFine: plan.alsoFine,
    hint: plan.short || stepOf(pos, bestMove, side).short,
  };
}

/** What the move does for you, by the kind of move it is. */
function everydayPlan(pos, side, analysis, bestMove) {
  const category = moveCategory(pos, bestMove, side);
  if (!INSTRUCTIVE.has(category)) return decoyPlan(pos, side, bestMove) || quietPlan(pos, side, analysis, bestMove);

  const moveFacts = facts(pos, bestMove);
  const plan = { category, short: shortFor(pos, side, category, moveFacts) };
  if (category === 'passer') return Object.assign(plan, passerPlan(pos, side, bestMove));
  const from = pieceOn(pos, chess.moveFrom(bestMove));
  const to = chess.squareName(chess.moveTo(bestMove));
  // A check is the first thing to know about a move, whatever else it does.
  if (givesCheck(pos, bestMove) && !pos.board[chess.moveTo(bestMove)]) {
    const others = moveFacts.filter(fact => fact.kind !== 'check');
    plan.givesCheck = true;
    plan.text =
      `Your ${from} can give check from ${to}, and they have to deal with that first.` +
      (others.length ? ` ${capitalise(factLine(others))}.` : '');
    return plan;
  }
  return Object.assign(plan, planText(pos, side, analysis, bestMove, category, moveFacts));
}

function planText(pos, side, analysis, move, category, moveFacts) {
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const piece = pieceOn(pos, from);
  const square = chess.squareName(to);
  const pawn = `${FILES[chess.fileOf(from)]}-pawn`;
  // "From there it attacks their queen.", or the fallback if there is nothing particular to say
  const why = (start, fallback) => (moveFacts.length ? `${capitalise(start + factLine(moveFacts))}.` : fallback);

  switch (category) {
    case 'recapture':
      return { text: `Their ${pieceOn(pos, to)} just captured, and you can capture it in return.` };
    case 'castle':
      return {
        text: 'Castle. Your king is still in the middle, where lines can open up against it. Castling tucks it away and brings a rook toward the centre.',
      };
    case 'develop':
      return {
        text: `Put it on ${square}. ${why('From there ', 'That brings it into the game.')}`,
        alsoFine: otherDevelopingMove(pos, side, analysis, from),
      };
    case 'free':
      return { text: freeText(pos, side, analysis, move) };
    case 'center':
      return { text: `Push your ${pawn} to ${square}. ${why('', 'It gives your pieces room.')}` };
    case 'connect':
      return {
        text: 'Move your queen off the back row, so the rooks protect each other and can reach the open files.',
      };
    case 'rook': {
      const file = FILES[chess.fileOf(to)];
      return {
        text:
          `Move it to ${square}. ` +
          (chess.describe(pos, move).has('rookOpen')
            ? `The ${file}-file has no pawns, so a rook there can reach deep into their side.`
            : `Only their pawn is on the ${file}-file, so a rook there presses against that pawn.`),
      };
    }
    case 'break': {
      const types = piecesOf(pos, side).map(s => chess.typeAt(pos, s));
      const helped = [
        types.includes(chess.ROOK) && 'rooks',
        types.includes(chess.BISHOP) && 'bishops',
        types.includes(chess.QUEEN) && 'queen',
      ].filter(Boolean);
      return {
        text:
          `Push your ${pawn} into their pawns. ` +
          (helped.length
            ? `That opens lines for your ${andList(helped.slice(0, 2))}.`
            : 'Trading pawns there can leave you with one that nobody can stop.'),
      };
    }
    case 'kingActive':
      return {
        text: "Walk it toward the centre and the pawns. With few pieces left it's hard to checkmate, so it can go and attack pawns.",
      };
    case 'improve':
      return { text: `Move your ${piece} to ${square}. ${why('There ', 'It does more from there.')}` };
    case 'attack':
      return { text: attackText(pos, move) };
    case 'win':
      return { text: `Their ${takenPiece(pos, move)} isn't protected well enough. Take it with your ${piece}.` };
  }
  return { text: '' };
}

/** The best move and any move so close to it that the difference doesn't matter. */
function goodMoves(pos, analysis) {
  const root = analysis.root || [];
  const top = Math.max(...root.map(option => option.score));
  return root
    .filter(option => option.score >= top - CLOSE_ENOUGH)
    .sort((a, b) => b.score - a.score)
    .map(option => pos.fromUci(option.move))
    .filter(Boolean);
}

function otherDevelopingMove(pos, side, analysis, from) {
  const other = goodMoves(pos, analysis).find(
    move => chess.moveFrom(move) !== from && moveCategory(pos, move, side) === 'develop' && facts(pos, move).length,
  );
  if (!other) return '';
  return `Also fine: your ${pieceOn(pos, chess.moveFrom(other))} to ${chess.squareName(chess.moveTo(other))}.`;
}

function freeText(pos, side, analysis, move) {
  const stuck = freedBy(pos, move, side);
  const options = goodMoves(pos, analysis);
  const pawns = (options.length ? options : [move]).filter(
    option =>
      chess.typeAt(pos, chess.moveFrom(option)) === chess.PAWN &&
      freedBy(pos, option, side).some(square => stuck.includes(square)),
  );
  const names = [...new Set(pawns.map(option => `${FILES[chess.fileOf(chess.moveFrom(option))]}-pawn`))];
  return (
    `Your ${pieceOn(pos, stuck[0])} is boxed in by your own pawns. ` +
    `Moving your ${orList(names)} opens a path for it.`
  );
}

function attackText(pos, move) {
  const to = chess.moveTo(move);
  const piece = pieceOn(pos, chess.moveFrom(move));
  const targets = threatTargets(pos, move);
  const sameKind = targets.find(square => offersTrade(positionAfter(pos, [pos.uci(move)]), to, square));
  if (sameKind != null) {
    return (
      `Your ${piece} can go to ${chess.squareName(to)} and offer a trade for their ${pieceOn(pos, sameKind)}. ` +
      'If they take, you take back.'
    );
  }
  return (
    `Your ${piece} can go to ${chess.squareName(to)} and attack their ` +
    `${andList(targets.map(square => pieceOn(pos, square)))}. ` +
    'They have to react to that instead of making plans.'
  );
}

/** A move with no lesson in it: say what it does, and say so if that isn't much. */
function quietPlan(pos, side, analysis, bestMove) {
  const from = chess.moveFrom(bestMove);
  const to = chess.moveTo(bestMove);
  const moveFacts = facts(pos, bestMove, analysis.pv);
  if (moveFacts.length) {
    let action = `Your ${pieceOn(pos, from)} can go there.`;
    if (chess.typeAt(pos, from) === chess.PAWN) action = `Move it to ${chess.squareName(to)}.`;
    if (pos.board[to]) action = `Use your ${pieceOn(pos, from)}.`;
    return {
      category: 'quiet',
      short: moveFacts[0].short,
      text: `${action} ${capitalise(factLine(moveFacts)).replace(/^It trades/, 'That trades')}.`,
    };
  }
  let text =
    (analysis.risk ? 'The best move is a bold one: ' : 'Nothing is urgent. The best move is a small one: ') +
    `${moveWords(pos, bestMove).toLowerCase()}.`;
  const them = side ^ 1;
  const theirPassers = chess.gamePhase(pos) === 'endgame' ? passedPawns(pos, them) : [];
  if (theirPassers.length) {
    const furthest = theirPassers.sort((a, b) => chess.rowFromHome(b, them) - chess.rowFromHome(a, them))[0];
    text += ` Keep an eye on their passed pawn on ${chess.squareName(furthest)}. A piece in front of it stops it.`;
  }
  return { category: 'quiet', text };
}

/** Any bishop, rook or queen: the pieces that need open lines. */
const hasLinePieces = (pos, side) =>
  piecesOf(pos, side).some(square => [chess.BISHOP, chess.ROOK, chess.QUEEN].includes(chess.typeAt(pos, square)));

function shortFor(pos, side, category, moveFacts) {
  if (category === 'break') return hasLinePieces(pos, side) ? 'opens lines' : 'trades pawns';
  // The fact that this kind of move is about. Other kinds just use the first one.
  const wanted = { attack: 'attack', win: 'win', rook: 'open' }[category];
  const fact = wanted ? moveFacts.find(f => f.kind === wanted) : moveFacts[0];
  return fact ? fact.short : '';
}

/** Names the exact piece whenever it can. */
function titleFor(pos, side, move, plan) {
  const { category } = plan;
  const from = chess.moveFrom(move);
  const to = chess.moveTo(move);
  const piece = pieceOn(pos, from);
  if (pos.board[to] && category !== 'recapture') return `Take their ${pieceOn(pos, to)}`;
  if (plan.givesCheck) return `Give check with your ${piece}`;
  if (plan.title) return plan.title;
  switch (category) {
    case 'win':
      // Nothing stands on the square, so this is a pawn taking another as it passes.
      return `Take their ${takenPiece(pos, move)} in passing`;
    case 'develop':
      return `Bring out your ${piece}`;
    case 'castle':
      return 'Get your king safe';
    case 'center':
      return CENTRE.includes(from) ? `Push your ${piece} to ${chess.squareName(to)}` : 'Put a pawn in the centre';
    case 'connect':
      return 'Connect your rooks';
    case 'rook':
      return `Put your ${piece} on the ${FILES[chess.fileOf(to)]}-file`;
    case 'break':
      return hasLinePieces(pos, side) ? 'Open lines with a pawn' : 'Trade pawns to break through';
    case 'passer':
      return `Push your passed pawn on ${chess.squareName(from)}`;
    case 'kingActive':
      return 'Bring your king forward';
    case 'improve':
      return `Give your ${piece} a better square`;
    case 'attack':
      return attackTitle(pos, move);
    case 'recapture':
      return 'Take back';
    case 'free':
      return `Free your ${nameAt(pos, freedBy(pos, move, side)[0])}`;
    default:
      return chess.typeAt(pos, from) === chess.PAWN
        ? `Push your ${piece}`
        : `Put your ${nameAt(pos, from)} on ${chess.squareName(to)}`;
  }
}

function attackTitle(pos, move) {
  const name = nameAt(pos, chess.moveFrom(move));
  const targets = threatTargets(pos, move);
  const after = positionAfter(pos, [pos.uci(move)]);
  if (targets.some(square => offersTrade(after, chess.moveTo(move), square))) return `Offer to trade ${name}s`;
  return `Attack their ${pieceOn(pos, targets[0])} with your ${name}`;
}
