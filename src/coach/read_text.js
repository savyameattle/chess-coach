// Reading a typed question: which pieces, squares and moves the words name.

import * as chess from '../engine/index.js';

const PIECE_WORDS = [
  [/\b(?:pawns?)\b/, chess.PAWN],
  [/\b(?:knights?|horses?|horsey|horsie)\b/, chess.KNIGHT],
  [/\b(?:bishops?)\b/, chess.BISHOP],
  [/\b(?:rooks?|castles?(?= (?:on|to|takes|take)))\b/, chess.ROOK],
  [/\b(?:queens?)\b/, chess.QUEEN],
  [/\b(?:kings?)\b/, chess.KING],
];

export const TAKING =
  /\b(?:takes?|took|taking|captures?|captured|capturing|x|eats?|ate|kills?|killed|grabs?|wins?|gets?|sacrific\w*|sac|trad(?:es?|ed|ing)|swap(?:s|ped|ping)?|exchanged?)\b/;

const CASTLING = /\bcastl(?:e|es|ing|ed)\b/;

// People type fast: "whats", "didnt" and "bishp" are read as what they mean.

const NOT_WITHOUT_APOSTROPHE = /\b(did|does|do|is|are|was|were|would|could|should|have|has|had|ca|wo)nt\b/gi;
const PIECE_SPELLINGS = ['pawn', 'knight', 'bishop', 'queen'].flatMap(name => [name, `${name}s`]);
const REAL_WORDS = ['pain', 'paws', 'queue', 'queer'];

/** The words in lower case, without punctuation, spelled properly, and with a space at both ends. */
export const tidy = text => tidyKeepingCapitals(text).toLowerCase();

function tidyKeepingCapitals(text) {
  const words = String(text)
    .replace(/[’‘`]/g, "'")
    .replace(/[?!,;"“”]|\.(?=\s|$)/g, ' ')
    .replace(NOT_WITHOUT_APOSTROPHE, "$1n't")
    .replace(/\bwhats\b/gi, "what's")
    .replace(/\bwhos\b/gi, "who's")
    .replace(/\b(?:u|ya)\b/gi, 'you')
    .replace(/\by\b/gi, 'why')
    .replace(/[a-z]{4,}/gi, fixSpelling)
    .replace(/\s+/g, ' ')
    .trim();
  return ` ${words} `;
}

function fixSpelling(word) {
  const typed = word.toLowerCase();
  if (/^nights?$/.test(typed)) return `k${typed}`;
  if (/^(?:rok|rrok|roook|rock|roko|rokk)s?$/.test(typed)) return typed.endsWith('s') ? 'rooks' : 'rook';
  if (REAL_WORDS.includes(typed) || PIECE_SPELLINGS.includes(typed)) return word;
  return PIECE_SPELLINGS.find(name => isOneOff(typed, name)) || word;
}

/** The same word but for one letter: missing, extra, wrong, or two swapped. The first letter has to be right. */
function isOneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  const restA = a.slice(same);
  const restB = b.slice(same);
  const isWrongLetter = restA.slice(1) === restB.slice(1);
  const isExtraLetter = restA.slice(1) === restB;
  const isMissingLetter = restA === restB.slice(1);
  const isSwapped = restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2);
  return isWrongLetter || isExtraLetter || isMissingLetter || isSwapped;
}

/** The kind of piece the words name, or 0. When they name several, it's the least valuable one. */
export function pieceIn(words) {
  const found = PIECE_WORDS.find(([pattern]) => pattern.test(words));
  return found ? found[1] : 0;
}

/** All the pieces the words name, in the order they appear. */
export function piecesIn(words) {
  return PIECE_WORDS.flatMap(([pattern, type]) =>
    [...words.matchAll(new RegExp(pattern.source, 'g'))].map(match => ({ index: match.index, type })),
  ).sort((a, b) => a.index - b.index);
}

/** The squares the words name, in order. */
export const squaresIn = words => [...words.matchAll(/\b([a-h][1-8])\b/g)].map(([, name]) => chess.parseSquare(name));

/** Whose piece it is: 'me', 'they', or '' when the words don't say. */
export function ownerIn(words) {
  if (/\b(?:their|his|her|its|theirs|enemy|opponent'?s|bot'?s|computer'?s)\b/.test(words)) return 'they';
  return /\b(?:my|mine|our)\b/.test(words) && !/\b(?:opponent|bot|computer)\b/.test(words) ? 'me' : '';
}

/**
 * @typedef {Object} MoveWords What the words say about a move. Whatever they leave out is null.
 * @property {?number} mover The kind of piece that moves.
 * @property {?number} target The kind of piece it takes.
 * @property {boolean} isCapture
 * @property {boolean} isCastling
 * @property {?number} from
 * @property {?number} to
 */

/** @return {MoveWords} */
export function moveDescribed(words) {
  const squares = squaresIn(words);
  return {
    ...whoTakesWhat(words),
    from: squares.length > 1 ? squares[0] : null,
    to: squares.length ? squares[squares.length - 1] : null,
    isCastling: CASTLING.test(words),
  };
}

/** "The bishop takes my rook", or "take the rook with my bishop". */
function whoTakesWhat(words) {
  const pieces = piecesIn(words);
  const verb = TAKING.exec(words);
  if (!verb) return { mover: pieces.length ? pieces[0].type : null, target: null, isCapture: false };

  const before = pieces.filter(piece => piece.index < verb.index);
  const after = pieces.filter(piece => piece.index > verb.index);
  const using = /\b(?:with|using)\b/.exec(words);
  const isAfterUsing = !!using && after.length > 0 && after[0].index > using.index;
  let mover = null;
  if (before.length) mover = before[before.length - 1].type;
  else if (using && (after.length > 1 || isAfterUsing)) mover = after[after.length - 1].type;
  const target = after.length && !isAfterUsing ? after[0].type : null;
  // "Sacrifice my knight": the knight is the piece that goes, not the piece that gets taken.
  if (verb[0].startsWith('sac')) return { mover: target || mover, target: null, isCapture: false };
  return { mover, target, isCapture: true };
}

/**
 * The legal move the words describe: "Nf3", "e4", "knight to f3", "bishop takes rook", "castle".
 * @return {?{move: number, uci: string, isSure: boolean}} `isSure` is false if other moves fit the words too.
 */
export function findMove(pos, text) {
  // Whose piece it is doesn't matter: only one side can move.
  const withCapitals = tidyKeepingCapitals(String(text).replace(/\b(?:my|their|his|her)\b/gi, ' '));
  const words = withCapitals.toLowerCase();
  const legal = pos.legal();
  const found = (move, isSure = true) => (move ? { move, uci: pos.uci(move), isSure } : null);

  const written = byNotation(pos, legal, withCapitals) || bySquares(pos, legal, words);
  if (written) return found(written);
  if (CASTLING.test(words) && !/\bcastle (?:on|to|takes?)\b/.test(words)) return found(byCastling(legal, words));

  const described = moveDescribed(words);
  if (described.to === null && !(described.isCapture && (described.target || described.mover))) return null;
  const fitting = legal.filter(move => fitsDescription(pos, move, described));
  if (fitting.length) {
    const gain = move =>
      chess.isCapture(move)
        ? chess.captureGain(pos, chess.moveFrom(move), chess.moveTo(move), chess.isEnPassant(move))
        : 0;
    fitting.sort((a, b) => gain(b) - gain(a));
    return found(fitting[0], fitting.length === 1);
  }
  // A bare square that no pawn can reach: any piece will do.
  if (described.mover || described.isCapture) return null;
  const reaching = legal.filter(move => chess.moveTo(move) === described.to);
  return found(reaching[0], reaching.length === 1);
}

/** "Nf3", "exd5", "O-O" */
function byNotation(pos, legal, text) {
  const match = text.match(
    /(?:^|\s)((?:[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|O-O(?:-O)?|0-0(?:-0)?)(?:=?[QRBN])?)[+#]?(?=\s)/,
  );
  if (!match) return 0;
  const typed = match[1].replace(/0/g, 'O').replace(/=/, '');
  return (
    legal.find(move => pos.san(move).replace(/[+#=]/g, '') === typed) ||
    legal.find(move => pos.san(move).replace(/[+#=x]/g, '') === typed.replace('x', ''))
  );
}

/** "e2e4", "d2 to d4" */
function bySquares(pos, legal, words) {
  const match = words.match(/\b([a-h][1-8])\s?(?:to|-|x|takes)?\s?([a-h][1-8])\b/);
  return match ? legal.find(move => pos.uci(move).startsWith(match[1] + match[2])) : 0;
}

function byCastling(legal, words) {
  const castling = legal.filter(chess.isCastling);
  const toColumn = column => castling.find(move => chess.fileOf(chess.moveTo(move)) === column);
  const isLong = /\b(?:queen ?side|long|left)\b/.test(words);
  return (isLong && toColumn(2)) || toColumn(6) || castling[0];
}

function fitsDescription(pos, move, { mover, target, isCapture, from, to }) {
  const start = chess.moveFrom(move);
  const end = chess.moveTo(move);
  if (chess.promotionOf(move) && chess.promotionOf(move) !== chess.QUEEN) return false;
  if (mover && chess.typeAt(pos, start) !== mover) return false;
  if (isCapture && !chess.isCapture(move)) return false;
  if (target && (chess.typeAt(pos, end) || chess.PAWN) !== target) return false;
  // "The bishop on c4 takes": the only square named is where it starts.
  const isStart = from === null && start === to && mover && isCapture;
  if (to !== null && end !== to && !isStart) return false;
  if (from !== null && start !== from) return false;
  // A square on its own means a pawn move.
  return !!mover || isCapture || chess.typeAt(pos, start) === chess.PAWN;
}
