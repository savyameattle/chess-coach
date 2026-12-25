// Putting pieces, squares and moves into words.

import * as chess from '../engine/index.js';

export const FILES = 'abcdefgh';

export const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export const TACTIC_NAMES = {
  fork: 'a fork',
  pin: 'a pin',
  skewer: 'a skewer',
  discovered: 'a discovered attack',
  discheck: 'a discovered check',
  doublecheck: 'a double check',
  defender: 'a chance to remove a defender',
  wins: 'a chance to win something',
  mate: 'a checkmate',
  backrank: 'a back-rank mate',
  promote: 'a promotion',
  check: 'a check',
};

export const TAB_TITLES = {
  why: 'Why?',
  next: 'If I ignore it?',
  do: 'What can I do?',
  idea: 'The idea',
  also: 'Other good moves',
  big: 'Big picture',
  where: 'Where?',
  show: 'Show me',
};

const HTML_CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Makes any text safe to put inside the page's HTML. */
export const escapeHtml = text => String(text).replace(/[&<>"']/g, character => HTML_CODES[character]);

export const capitalise = text => (text ? text[0].toUpperCase() + text.slice(1) : text);
export const uncapitalise = text => (text ? text[0].toLowerCase() + text.slice(1) : text);

/** Capitalises the first letter, even when it sits inside a `<b>`. */
export const capitaliseInTag = html =>
  html.replace(/^(<b>)?(.)/, (_, tag, letter) => (tag || '') + letter.toUpperCase());

export const paragraphs = (...texts) =>
  texts
    .filter(Boolean)
    .map(text => `<p>${text}</p>`)
    .join('');

export const oneOrMany = (count, one, many) => (count === 1 ? one : many);

const joinWith = (word, items) =>
  items.length <= 1 ? items[0] || '' : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;

export const orList = items => joinWith('or', items);
export const andList = items => joinWith('and', items);

export const typeName = type => chess.PIECE_NAMES[type];
export const nameAt = (pos, square) => typeName(chess.typeAt(pos, square));
export const pieceOn = (pos, square) => `${nameAt(pos, square)} on ${chess.squareName(square)}`;

export const whose = (pos, square, you) => (chess.sideAt(pos, square) === you ? 'your ' : 'their ');
export const ownedName = (pos, square, you) => whose(pos, square, you) + nameAt(pos, square);
export const ownedPiece = (pos, square, you) => whose(pos, square, you) + pieceOn(pos, square);

/** "a knight (3 points)" */
export function pieceAndPoints(type) {
  const points = chess.POINTS[type];
  return `a ${typeName(type)} (${points} ${oneOrMany(points, 'point', 'points')})`;
}

/** "a rook, a knight and two pawns", from a list of piece types. */
export function countPieces(types) {
  const counts = {};
  for (const type of types) counts[type] = (counts[type] || 0) + 1;
  const biggestFirst = Object.keys(counts)
    .map(Number)
    .sort((a, b) => b - a);
  return andList(
    biggestFirst.map(type => {
      const count = counts[type];
      return count === 1 ? `a ${typeName(type)}` : `${NUMBER_WORDS[count] || count} ${typeName(type)}s`;
    }),
  );
}

/** What a capture takes: "pawn on d5". A pawn taken in passing (en passant) stands next to where the other one lands. */
export function takenPiece(pos, move) {
  const to = chess.moveTo(move);
  if (!chess.isEnPassant(move)) return pieceOn(pos, to);
  return `pawn on ${chess.squareName(chess.rowOf(chess.moveFrom(move)) * 16 + chess.fileOf(to))}`;
}

/** The straight line that two squares share: "the e-file", "the row" or "the diagonal". */
export function lineName(a, b) {
  if (chess.fileOf(a) === chess.fileOf(b)) return `the ${FILES[chess.fileOf(a)]}-file`;
  return chess.rowOf(a) === chess.rowOf(b) ? 'the row' : 'the diagonal';
}

/** "Knight takes pawn on e5" */
export function moveWords(pos, move) {
  if (chess.isCastling(move)) return 'Castling';
  const to = chess.moveTo(move);
  const piece = capitalise(nameAt(pos, chess.moveFrom(move)));
  const square = chess.squareName(to);
  if (!chess.isCapture(move)) return `${piece} to ${square}`;
  return `${piece} takes ${takenName(pos, to)} on ${square}`;
}

/** The piece a capture takes. An empty square means a pawn taken in passing. */
const takenName = (pos, to) => (pos.board[to] ? nameAt(pos, to) : 'pawn');

/** Move number `index` of a line, in words. */
export function moveWordsIn(pos, line, index) {
  const after = pos.clone();
  for (const uci of line.slice(0, index)) after.make(after.fromUci(uci));
  return moveWords(after, after.fromUci(line[index]));
}

/** What someone did: "Marlow took your bishop on a6 with a knight", "You moved your knight to f3". */
export function movedWords(who, pos, uci) {
  const move = pos.fromUci(uci);
  if (!move) return '';
  if (chess.isCastling(move)) return `${who} castled`;
  const isYou = who === 'You';
  const to = chess.moveTo(move);
  const square = chess.squareName(to);
  const piece = nameAt(pos, chess.moveFrom(move));
  const isOnlyOne = piece === 'king' || piece === 'queen';
  const theirs = isOnlyOne ? 'their' : 'a';
  const mover = `${isYou ? 'your' : theirs} ${piece}`;
  const promoted = chess.promotionOf(move);
  const ending = promoted ? ` and got a ${typeName(promoted)}` : '';
  if (!chess.isCapture(move)) return `${who} moved ${mover} to ${square}${ending}`;
  return `${who} took ${isYou ? 'their' : 'your'} ${takenName(pos, to)} on ${square} with ${mover}${ending}`;
}

/** The same sentence from the other player's side. */
export const swapSides = text =>
  text
    .replace(/\b(your|their)\b/g, word => (word === 'your' ? 'their' : 'your'))
    .replace('no enemy pawn', 'none of your pawns');

/** A move and its reason: "Knight to f3: it attacks their pawn on e5." */
export function moveAnd(words, why) {
  if (!why) return `${words}.`;
  // "Pawn takes knight on c3" already says what it wins, so only add what else it does.
  const win = / takes /.test(words) && /^it (?:wins|takes back) their .*?(?:, and (it .*))?$/.exec(why);
  if (!win) return `${words}: ${why}.`;
  const [, extra] = win;
  if (!extra) return `${words}.`;
  const alsoDoes = capitalise(extra)
    .replace(/^It can now /, 'It can ')
    .replace(/^It /, 'It also ')
    .replace(/^It also can /, 'It can also ');
  return `${words}. ${alsoDoes}.`;
}
