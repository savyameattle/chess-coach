// "What is a pin?" and "How does a knight move?" These have the same answer in every game.

import * as chess from '../engine/index.js';
import { GLOSSARY } from './glossary.js';
import { pieceIn } from './read_text.js';

const PIECE_FACTS = {
  [chess.PAWN]:
    'A pawn moves one square straight ahead, or two from where it starts. It captures diagonally. If it reaches the far side it becomes any piece you like, nearly always a queen. Worth 1 point.',
  [chess.KNIGHT]:
    'A knight moves in an L: two squares one way, then one to the side. It is the only piece that can jump over others. Worth 3 points.',
  [chess.BISHOP]: 'A bishop moves diagonally as far as it likes, so it stays on one colour all game. Worth 3 points.',
  [chess.ROOK]:
    'A rook moves in straight lines, along rows and columns. It needs columns without pawns to be useful. Worth 5 points.',
  [chess.QUEEN]:
    'A queen moves like a rook and a bishop together. Worth 9 points, so nearly any trade for it is a bad one.',
  [chess.KING]:
    "A king moves one square in any direction, but never onto a square they attack. If it's attacked and can't get out of it, that's checkmate.",
};

export const HOW_IT_MOVES = {
  [chess.PAWN]: 'Pawns move straight ahead and capture diagonally.',
  [chess.KNIGHT]: 'Knights move in an L: two squares one way, then one to the side.',
  [chess.BISHOP]: "Bishops only move diagonally, and can't jump over pieces.",
  [chess.ROOK]: "Rooks only move in straight lines, and can't jump over pieces.",
  [chess.QUEEN]: "Queens move straight or diagonally, and can't jump over pieces.",
  [chess.KING]: 'Kings move one square at a time, and never into check.',
};

// Words that aren't in the glossary, because they are too common to underline everywhere.
const COMMON_WORDS = [
  [
    /\ben ?passant|in passing\b/,
    'If a pawn moves two squares and lands right beside your pawn, you can take it as if it had only moved one. You have to do it straight away, on your next move.',
  ],
  [
    /\bstalemate\b/,
    "The player to move isn't in check but has no legal move. The game is a draw, even if one side is far ahead.",
  ],
  [
    /\bcheck ?mate\b/,
    "The king is attacked and there is no way out: it can't move, nothing can block, and the attacker can't be taken. The game is over.",
  ],
  [
    /\bcheck\b/,
    'The king is under attack. You have to deal with it on that move: move the king, block, or take the attacker.',
  ],
  [/\bpromot\w*\b/, 'When a pawn reaches the last row it turns into another piece, nearly always a queen.'],
  [
    /\bpoints?|worth\b/,
    'Pawn 1, knight 3, bishop 3, rook 5, queen 9. Use it to judge trades: giving a rook for a knight costs you 2 points.',
  ],
  [
    /\bsacrific\w*\b/,
    'Giving something up on purpose, because you get more back in a few moves: a bigger piece, or checkmate.',
  ],
  [/\bblunders?\b/, 'A move that throws away something big: usually a piece for nothing, or a game you were winning.'],
  [
    /\bmiss(?:es|ed)?\b/,
    "You had something good, like a free piece or a checkmate, and played another move. You didn't lose anything of yours, but the chance is gone.",
  ],
  [/\bmistakes?\b/, 'A move that makes your position clearly worse. Not as costly as a blunder.'],
  [/\bslips?\b/, 'A small mistake. There was a better move, but it does not cost much.'],
  [
    /[+\u2212-] ?\d|\bm\d\b|\bthe (?:bar|number|score)\b/,
    'The number beside the board says who is ahead, counted in pawns. +2 means White is about two pawns ahead, \u22122 means Black is. M3 means checkmate in 3 moves.',
  ],
  [/\btempo\b/, 'One move, thought of as time. If you attack something and they have to run, you gained a move.'],
];

const NAMES_A_SQUARE = /\b[a-h][1-8]\b/;

/**
 * @param {TypedQuestion} typed
 * @return {?Question}
 */
export function askAboutWords(typed) {
  if (typed.says(/\bcastl\w*\b.*\b(?:through|out of|in|into|while in) check\b/)) {
    return typed.say(
      "No. You can't castle while you're in check, and your king can't land on or cross a square they attack.",
    );
  }
  const text = ruleOfPiece(typed) || meaningOf(typed);
  return text ? typed.say(text) : null;
}

/** "Can pawns move backwards", "can a king take a queen", "how much is a rook worth". */
function ruleOfPiece(typed) {
  const match =
    /^ (?:so |but |and )?(?:can|do|does|are|must|when can|how can|how far can) (an? |the )?(pawn|knight|horse|bishop|rook|castle|queen|king)(s?) /.exec(
      typed.words,
    );
  // "Can the knight take" is about the one on the board.
  const isGeneral = match && (match[3] || /^an?\b/.test(match[1]));
  if (isGeneral && !typed.says(/\b(?:my|their|now|this|that|here)\b/) && !typed.says(NAMES_A_SQUARE)) {
    const type = pieceIn(` ${match[2]} on `);
    const no = type === chess.PAWN && typed.says(/\bback(?:wards?)?\b/) ? 'No. ' : '';
    const more = type === chess.KING ? ' It can take a piece next to it if nothing protects that piece.' : '';
    return no + PIECE_FACTS[type] + more;
  }
  return typed.says(/\bworth\b/) && typed.piece ? PIECE_FACTS[typed.piece] : '';
}

/** "What is a pin", "explain discovered attack". */
function meaningOf(typed) {
  const { words, piece } = typed;
  const asksMeaning = /\b(?:what(?:'s| is| are| does)|define|meaning|mean|explain|how do(?:es)?)\b/;
  const isAboutThisGame = /\b(?:plan|threat|point of|happens?|winning|best|idea|should|my|their|biggest|worst|wrong)\b/;
  if (!typed.says(asksMeaning) || typed.says(isAboutThisGame) || typed.says(NAMES_A_SQUARE)) return '';

  if (piece && typed.says(/\bhow do(?:es)?\b.*\b(?:moves?|work|capture|take)\b/)) return PIECE_FACTS[piece];
  const entry = GLOSSARY.find(({ pattern }) => pattern.test(words));
  if (entry) return entry.meaning;
  const common = COMMON_WORDS.find(([pattern]) => pattern.test(words));
  if (common) return common[1];
  const isWhatIs = typed.says(/\b(?:what(?:'s| is)|define)\b (?:a|an|the)? ?\w+ *$/);
  return isWhatIs && piece ? PIECE_FACTS[piece] : '';
}
