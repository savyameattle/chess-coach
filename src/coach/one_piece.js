// Questions about one piece: is it safe, what attacks it, is it pinned, where can it go?

import * as chess from '../engine/index.js';
import { positionAfter } from './lines.js';
import { dangers, piecesOf, realAttackers, valueAt } from './position.js';
import { mateIn } from './score.js';
import { afterTake } from './taking.js';
import { andList, capitalise, moveWords, ownedPiece, paragraphs, typeName, uncapitalise, whose } from './words.js';

const arrow = (from, to, who) => ({ from, to, who });
const ownerOf = (pos, square, you) => (chess.sideAt(pos, square) === you ? 'you' : 'they');

/** The most valuable of your pieces that can be won, or undefined. */
export const mostInDanger = ({ pos, side }) => dangers(pos, side).sort((a, b) => valueAt(pos, b) - valueAt(pos, a))[0];

/** @return {Question} "Is my knight safe?" */
export const safetyQuestion = (typed, square) =>
  typed.about(needForSafety(typed.context, square), ([result]) =>
    pieceSafety(typed.context, square, result, typed.yesMeans),
  );

/**
 * What the engine has to look at first: how they could take your piece once you've played the suggested move, if it's
 * still there. Nothing, if they can't.
 */
export function needForSafety({ pos, side, analysis }, square) {
  if (square === undefined || chess.sideAt(pos, square) !== side || chess.threatOn(pos, square) < 100) return [];
  if (chess.moveFrom(pos.fromUci(analysis.move)) === square) return [];
  const after = positionAfter(pos, [analysis.move]);
  if (after.inCheck() || chess.threatOn(after, square) < 60) return [];
  const gain = move => chess.captureGain(after, chess.moveFrom(move), square, false);
  const [take] = after
    .legal()
    .filter(move => chess.moveTo(move) === square)
    .sort((a, b) => gain(b) - gain(a));
  return take ? [{ after: [analysis.move, after.uci(take)] }] : [];
}

/**
 * @param {Context} context
 * @param {number} square
 * @param {Object=} result What the engine found after they take it, if needForSafety asked for that.
 * @param {string=} yesMeans See TypedQuestion.
 * @return {Answer}
 */
export function pieceSafety(context, square, result, yesMeans = '') {
  const { pos, side } = context;
  const yesOrNo = isSafe => {
    if (!yesMeans) return '';
    return isSafe === (yesMeans === 'safe') ? 'Yes. ' : 'No. ';
  };
  return (
    (result && ifTaken(context, square, result, yesMeans, yesOrNo)) || {
      ...asItStands(context, square, yesOrNo),
      lines: realAttackers(pos, square, chess.sideAt(pos, square) ^ 1).map(attacker =>
        arrow(attacker, square, ownerOf(pos, attacker, side)),
      ),
    }
  );
}

/** They can take it, but only at a price. This has to be said, or the answer would disagree with the suggestion. */
function ifTaken(context, square, result, yesMeans, yesOrNo) {
  const { pos, side } = context;
  const [{ after }] = needForSafety(context, square);
  const taking = afterTake(pos, after.slice(0, 1), after[1], result, side);
  if (!taking) return null;
  const answer = { story: taking.story };
  if (taking.mate || taking.net >= 1) {
    let lead = yesMeans ? 'Not really. ' : '';
    if (yesMeans === 'safe') lead = 'For now, yes. ';
    return {
      ...answer,
      html: paragraphs(
        `${lead}${capitalise(taking.by)} can take it, but it costs them more than it wins. ${taking.text}`,
      ),
      marks: [[square, 'b']],
    };
  }
  if (chess.threatOn(pos, square) < 200) return null;
  return {
    ...answer,
    html: paragraphs(`${yesOrNo(false)}${capitalise(taking.by)} can take it. ${taking.text}`),
    marks: [[square, 'r']],
  };
}

function asItStands(context, square, yesOrNo) {
  const { pos, side } = context;
  const isYours = chess.sideAt(pos, square) === side;
  const isKing = chess.typeAt(pos, square) === chess.KING;
  const owner = chess.sideAt(pos, square);
  const attackers = realAttackers(pos, square, owner ^ 1);
  const protectors = realAttackers(pos, square, owner).filter(other => other !== square);
  const isLosing = !isKing && chess.threatOn(pos, square) >= 100;
  const name = capitalise(ownedPiece(pos, square, side));

  let text;
  if (isKing) {
    text = kingSafety(context, name, isYours, attackers, yesOrNo);
  } else if (!attackers.length) {
    text = `${yesOrNo(true)}Nothing attacks ${uncapitalise(name)} right now.`;
  } else if (isLosing) {
    const why = protectors.length
      ? `, and the trade goes ${isYours ? 'their' : 'your'} way.`
      : ', and nothing protects it.';
    text = `${yesOrNo(false)}${name} can be taken${why}`;
  } else {
    text =
      `${yesOrNo(true)}${name} is attacked, but it has enough protection: ` +
      `taking it would cost ${isYours ? 'them' : 'you'} at least as much.`;
  }
  return {
    html: paragraphs(text),
    evidence: attackers.length ? { attackers, protectors } : null,
    marks: [[square, isLosing && isYours ? 'r' : 'b']],
  };
}

function kingSafety({ pos, side, analysis }, name, isYours, attackers, yesOrNo) {
  if (attackers.length) {
    return `${yesOrNo(false)}${name} is in check from ${andList(attackers.map(from => ownedPiece(pos, from, side)))}.`;
  }
  if (isYours && analysis.threat && mateIn(analysis.threat.score) > 0) {
    return `${yesOrNo(false)}${name} isn't in check, but they're threatening checkmate.`;
  }
  if (!isYours && mateIn(analysis.score) > 0) {
    return `${yesOrNo(false)}${name} isn't in check yet, but you can force checkmate.`;
  }
  return `${yesOrNo(true)}${name} isn't in check, and I found no way to force checkmate.`;
}

/** What attacks a piece, or what protects it. */
export function attackersOrProtectors({ pos, side }, square, wantsProtectors) {
  const owner = chess.sideAt(pos, square);
  const found = realAttackers(pos, square, wantsProtectors ? owner : owner ^ 1).filter(other => other !== square);
  const name = ownedPiece(pos, square, side);
  const verb = wantsProtectors ? 'protect' : 'attack';
  const list = capitalise(andList(found.map(other => ownedPiece(pos, other, side))));
  const isSafe = !wantsProtectors && found.length && chess.threatOn(pos, square) < 100;
  return {
    html: paragraphs(
      found.length ? `${list} ${verb}${found.length > 1 ? '' : 's'} ${name}.` : `Nothing ${verb}s ${name} right now.`,
      isSafe && "It has enough protection, so taking it wouldn't win anything.",
    ),
    lines: found.map(other => arrow(other, square, ownerOf(pos, other, side))),
    marks: [[square, 'b']],
  };
}

/** Pieces that can't leave because their own king is behind them: [{ square, by }]. */
function pinsOn(pos, side) {
  const king = pos.kings[side];
  const checkers = chess.attackersOf(pos, king, side ^ 1);
  const pins = [];
  for (const square of piecesOf(pos, side)) {
    if (square === king) continue;
    // Lift the piece off the board: does that open a line to the king?
    const piece = pos.board[square];
    pos.board[square] = 0;
    const by = chess.attackersOf(pos, king, side ^ 1).find(attacker => !checkers.includes(attacker));
    pos.board[square] = piece;
    if (by !== undefined) pins.push({ square, by });
  }
  return pins;
}

/** "Is my knight pinned?" `type` is the kind of piece, or 0 for all of them. */
export function pinnedPieces({ pos, side }, type, isYesOrNo) {
  const pins = [...pinsOn(pos, side), ...pinsOn(pos, side ^ 1)].filter(
    ({ square }) => !type || chess.typeAt(pos, square) === type,
  );
  const describe = ({ square, by }) =>
    `${capitalise(ownedPiece(pos, square, side))} is pinned by ${ownedPiece(pos, by, side)}, ` +
    `because ${whose(pos, square, side)}king is behind it.`;
  const none = `No. ${type ? `No ${typeName(type)}` : 'Nothing'} is pinned to a king right now.`;
  return {
    html: paragraphs(pins.length ? (isYesOrNo ? 'Yes. ' : '') + pins.slice(0, 3).map(describe).join(' ') : none),
    lines: pins.map(({ square, by }) => arrow(by, pos.kings[chess.sideAt(pos, square)], ownerOf(pos, by, side))),
    marks: pins.map(({ square }) => [square, 'g']),
  };
}

/** Where your pieces of one kind can go, and whether moving one is a good idea now. */
export function whereItCanGo({ pos, side, analysis }, type) {
  const own = piecesOf(pos, side)
    .filter(square => chess.typeAt(pos, square) === type)
    .slice(0, 2);
  if (!own.length) return { html: paragraphs(`You don't have a ${typeName(type)} any more.`) };
  const safeSquares = square =>
    pos
      .legal()
      .filter(move => chess.moveFrom(move) === square)
      .map(chess.moveTo)
      .filter(to => chess.threatOn(positionAfter(pos, [chess.squareName(square) + chess.squareName(to)]), to) < 100);

  const describe = square => {
    const name = capitalise(ownedPiece(pos, square, side));
    if (!pos.legal().some(move => chess.moveFrom(move) === square)) {
      if (pinsOn(pos, side).some(pin => pin.square === square)) {
        return `${name} can't move right now, because it is pinned to your king.`;
      }
      return `${name} can't move right now${pos.inCheck() ? ', because you are in check' : ''}.`;
    }
    const safe = safeSquares(square).map(chess.squareName);
    if (!safe.length) return `${name} can move, but it could be taken wherever it goes.`;
    const more = safe.length > 6 ? ` and ${safe.length - 6} more squares` : '';
    return `${name} can safely go to ${andList(safe.slice(0, 6))}${more}.`;
  };

  const bestMove = pos.fromUci(analysis.move);
  const isOne = move => chess.typeAt(pos, chess.moveFrom(move)) === type;
  const good = (analysis.root || []).map(({ move }) => pos.fromUci(move)).find(move => move && isOne(move));
  const bestWords = uncapitalise(moveWords(pos, bestMove));
  let advice = `It isn't the piece to move now, though: ${bestWords} does more.`;
  if (good) advice = `${capitalise(moveWords(pos, good))} is a good move, about as good as anything else here.`;
  if (isOne(bestMove)) advice = `The best is <b>${bestWords}</b>.`;
  return {
    html: paragraphs(own.map(describe).join(' '), advice),
    lines: own.flatMap(square =>
      safeSquares(square)
        .slice(0, 8)
        .map(to => arrow(square, to, 'you')),
    ),
  };
}

/** "Can I fork something?" `trick` is 'fork', 'pin' or 'skewer'. */
export function canIMake({ pos, side, analysis }, trick) {
  const options = pos
    .legal()
    .map(move => ({ move, uci: pos.uci(move), motif: chess.motifs(pos, move).find(({ type }) => type === trick) }))
    .filter(({ move, uci, motif }) => motif && chess.threatOn(positionAfter(pos, [uci]), chess.moveTo(move)) < 100);
  const isGood = ({ uci }) => (analysis.root || []).some(({ move }) => move === uci);
  const pick = options.find(({ uci }) => uci === analysis.move) || options.find(isGood) || options[0];
  if (!pick) return { html: paragraphs(`Not right now. No safe move of yours makes a ${trick}.`) };

  const { move, uci, motif } = pick;
  const targets = (motif.squares || []).filter(square => pos.board[square] && chess.sideAt(pos, square) !== side);
  const attacks =
    trick === 'fork' ? `: it attacks ${andList(targets.map(square => ownedPiece(pos, square, side)))}` : '';
  return {
    html: paragraphs(
      `Yes. ${capitalise(moveWords(pos, move))} does it${attacks}.`,
      uci === analysis.move
        ? "It's also the best move here."
        : `The best move here is still ${uncapitalise(moveWords(pos, pos.fromUci(analysis.move)))}.`,
    ),
    lines: [arrow(chess.moveFrom(move), chess.moveTo(move), 'you')],
  };
}
