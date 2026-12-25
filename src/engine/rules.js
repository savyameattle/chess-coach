// The rules of chess: the board, legal moves, and reading and writing positions and moves as text.
//
// Squares are numbered 0 to 127 (the "0x88" layout): square = row * 16 + column, so a1 is 0 and h8 is 119. Half of the numbers
// are off the board, and `square & 0x88` tells you which, so a piece can't slide off one edge and back on at the other.
// A piece is its type plus 8 if it's black. A move is one whole number that packs from, to, promotion and flags: see packMove.

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export const WHITE = 0;
export const BLACK = 1;

const CAPTURE = 1;
const EN_PASSANT = 2;
const CASTLING = 4;
const DOUBLE_STEP = 8;

export const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14];
export const ROOK_STEPS = [1, -1, 16, -16];
export const BISHOP_STEPS = [17, 15, -17, -15];
export const KING_STEPS = [...ROOK_STEPS, ...BISHOP_STEPS];

/** The steps each type of piece takes. Pawns have their own rules. */
export const STEPS = [[], [], KNIGHT_STEPS, BISHOP_STEPS, ROOK_STEPS, KING_STEPS, KING_STEPS];

/** Bishops, rooks and queens keep going until something is in the way. */
export const slides = type => type === BISHOP || type === ROOK || type === QUEEN;

export const PIECE_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const PIECE_LETTERS = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];
const FEN_LETTERS = ' pnbrqk';
const FILES = 'abcdefgh';
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const packMove = (from, to, promotion, flags) => from | (to << 7) | (promotion << 14) | (flags << 17);
export const moveFrom = move => move & 127;
export const moveTo = move => (move >> 7) & 127;
export const promotionOf = move => (move >> 14) & 7;
export const moveFlags = move => (move >> 17) & 31;
export const isCapture = move => (moveFlags(move) & CAPTURE) !== 0;
export const isEnPassant = move => (moveFlags(move) & EN_PASSANT) !== 0;
export const isCastling = move => (moveFlags(move) & CASTLING) !== 0;

export const isOnBoard = sq => !(sq & 0x88);
export const fileOf = sq => sq & 7;
export const rowOf = sq => sq >> 4;
export const squareName = sq => FILES[sq & 7] + ((sq >> 4) + 1);
export const parseSquare = name => (name.charCodeAt(1) - 49) * 16 + (name.charCodeAt(0) - 97);

/** All 64 squares, from a1 to h8. */
export const SQUARES = Array.from({ length: 128 }, (_, sq) => sq).filter(isOnBoard);

export const pieceCode = (type, side) => type | (side << 3);
export const typeOf = piece => piece & 7;
export const sideOf = piece => piece >> 3;
export const typeAt = (pos, sq) => pos.board[sq] & 7;
export const sideAt = (pos, sq) => pos.board[sq] >> 3; // an empty square answers 0, the same as White, so check that something is there first

/** Whether this piece is on that square, which may be off the board. */
export const isAt = (board, sq, piece) => isOnBoard(sq) && board[sq] === piece;

/** The first square with a piece on it, going from `sq` in steps of `step`. -1 if the edge comes first. */
export function firstPieceAlong(board, sq, step) {
  let s = sq + step;
  while (isOnBoard(s) && !board[s]) s += step;
  return isOnBoard(s) ? s : -1;
}

export function forEachPiece(pos, visit) {
  for (const sq of SQUARES) if (pos.board[sq]) visit(sq, pos.board[sq]);
}

// The right to castle, one bit for each way. `through` is where the king starts, passes and lands, and none of those may be attacked.
const CASTLES = [
  { right: 1, letter: 'K', side: WHITE, rook: 7, empty: [5, 6], through: [4, 5, 6] },
  { right: 2, letter: 'Q', side: WHITE, rook: 0, empty: [3, 2, 1], through: [4, 3, 2] },
  { right: 4, letter: 'k', side: BLACK, rook: 0x77, empty: [0x75, 0x76], through: [0x74, 0x75, 0x76] },
  { right: 8, letter: 'q', side: BLACK, rook: 0x70, empty: [0x73, 0x72, 0x71], through: [0x74, 0x73, 0x72] },
];

/** Neither the king nor both rooks have moved. Something may still be in the way. */
export const canStillCastle = (pos, side) => (pos.castle & (side === WHITE ? 3 : 12)) !== 0;

// The rights that are left after a move from or to each square: moving the king or a rook, or losing a rook, ends them.
const RIGHTS_KEPT = new Int8Array(128).fill(15);
for (const { right, rook, through } of CASTLES) {
  RIGHTS_KEPT[rook] &= ~right;
  RIGHTS_KEPT[through[0]] &= ~right;
}

/** Where the rook stands before and after castling, as [from, to]. */
const castlingRook = (from, to) => (to > from ? [from + 3, from + 1] : [from - 4, from - 1]);

// Every position has a hash: a number made by combining one random number for each thing that's true of it, so that the same position
// always gets the same one ("Zobrist hashing"). It has two halves of 32 bits. The numbers must be the same every time, so they are
// made here instead of with Math.random.
let seed = 0x2545f491;
function nextRandom() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
}

function randomPairs(count) {
  const low = new Int32Array(count);
  const high = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    low[i] = nextRandom();
    high[i] = nextRandom();
  }
  return { low, high };
}

const PIECE_KEYS = randomPairs(16 * 128); // by piece * 128 + square
const CASTLE_KEYS = randomPairs(16);
const PASSING_KEYS = randomPairs(128);
const TURN_KEYS = randomPairs(1);

export class Position {
  /** @param {string} fen The position as text, in Forsyth-Edwards Notation. */
  constructor(fen = START) {
    const [rows, turn = 'w', castle = '-', passing = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
    /** What stands on each square, or 0. */
    this.board = new Int8Array(128);
    /** Where the kings are: [White's, Black's]. */
    this.kings = [0, 0];
    rows.split('/').forEach((row, i) => this.placeRow(row, 7 - i));
    this.turn = turn === 'w' ? WHITE : BLACK;
    /** The ways that castling is still allowed, as bits: see CASTLES. */
    this.castle = CASTLES.reduce((rights, { right, letter }) => (castle.includes(letter) ? rights | right : rights), 0);
    /** The square a pawn just jumped over, where it can be taken in passing. -1 if there's none. */
    this.ep = passing === '-' ? -1 : parseSquare(passing);
    /** Moves since the last capture or pawn move, counting both sides. */
    this.half = parseInt(half, 10) || 0;
    /** The move number, which goes up after Black's move. */
    this.full = parseInt(full, 10) || 1;
    /** For each move made so far, what's needed to take it back. */
    this.history = [];
    this.hashPosition();
  }

  placeRow(row, rank) {
    let file = 0;
    for (const letter of row) {
      if (letter >= '1' && letter <= '8') {
        file += Number(letter);
        continue;
      }
      const type = FEN_LETTERS.indexOf(letter.toLowerCase());
      const side = letter === letter.toLowerCase() ? BLACK : WHITE;
      const sq = rank * 16 + file;
      this.board[sq] = pieceCode(type, side);
      if (type === KING) this.kings[side] = sq;
      file++;
    }
  }

  /** Works the hash out from nothing. After that every move only changes what it has to. */
  hashPosition() {
    this.hashLow = 0;
    this.hashHigh = 0;
    forEachPiece(this, (sq, piece) => this.toggle(PIECE_KEYS, piece * 128 + sq));
    this.toggle(CASTLE_KEYS, this.castle);
    if (this.ep >= 0) this.toggle(PASSING_KEYS, this.ep);
    if (this.turn === BLACK) this.toggle(TURN_KEYS, 0);
  }

  /** Puts something into the hash, or takes it out again if it's already in. */
  toggle(keys, index) {
    this.hashLow ^= keys.low[index];
    this.hashHigh ^= keys.high[index];
  }

  /** A copy of the position. It doesn't remember the moves before it. */
  clone() {
    return new Position(this.fen());
  }

  fen() {
    const rows = [];
    for (let row = 7; row >= 0; row--) {
      let text = '';
      for (let file = 0; file < 8; file++) {
        const piece = this.board[row * 16 + file];
        if (!piece) {
          text += '1';
          continue;
        }
        const letter = FEN_LETTERS[typeOf(piece)];
        text += sideOf(piece) === BLACK ? letter : letter.toUpperCase();
      }
      rows.push(text.replace(/1+/g, ones => ones.length));
    }
    const rights = CASTLES.filter(({ right }) => this.castle & right).map(({ letter }) => letter);
    return [
      rows.join('/'),
      this.turn === WHITE ? 'w' : 'b',
      rights.join('') || '-',
      this.ep >= 0 ? squareName(this.ep) : '-',
      this.half,
      this.full,
    ].join(' ');
  }

  /** Whether any piece of `side` attacks the square. */
  attacked(sq, side) {
    const { board } = this;
    const behind = sq + (side === WHITE ? -16 : 16); // the row that a pawn attacks it from
    const pawn = pieceCode(PAWN, side);
    if (isAt(board, behind - 1, pawn) || isAt(board, behind + 1, pawn)) return true;
    const knight = pieceCode(KNIGHT, side);
    const king = pieceCode(KING, side);
    const queen = pieceCode(QUEEN, side);
    for (let i = 0; i < 8; i++) {
      if (isAt(board, sq + KNIGHT_STEPS[i], knight) || isAt(board, sq + KING_STEPS[i], king)) return true;
      const found = firstPieceAlong(board, sq, KING_STEPS[i]);
      const slider = pieceCode(i < 4 ? ROOK : BISHOP, side); // the first four steps are the straight ones
      if (found >= 0 && (board[found] === slider || board[found] === queen)) return true;
    }
    return false;
  }

  inCheck(side = this.turn) {
    return this.attacked(this.kings[side], side ^ 1);
  }

  /**
   * Every move the pieces can make, including ones that leave the king in check: `make` refuses those. With `capturesOnly`,
   * only captures and pawns that become a queen.
   * @return {Array<number>}
   */
  pieceMoves(capturesOnly) {
    const moves = [];
    for (let i = 0; i < 64; i++) {
      const sq = SQUARES[i];
      const piece = this.board[sq];
      if (!piece || sideOf(piece) !== this.turn) continue;
      const type = typeOf(piece);
      if (type === PAWN) {
        this.addPawnMoves(moves, sq, capturesOnly);
      } else {
        this.addMovesOf(type, moves, sq, capturesOnly);
      }
    }
    if (!capturesOnly) this.addCastling(moves);
    return moves;
  }

  addMovesOf(type, moves, from, capturesOnly) {
    const steps = STEPS[type];
    const keepsGoing = slides(type);
    for (let i = 0; i < steps.length; i++) {
      let to = from + steps[i];
      while (isOnBoard(to)) {
        const piece = this.board[to];
        if (piece) {
          if (sideOf(piece) !== this.turn) moves.push(packMove(from, to, 0, CAPTURE));
          break;
        }
        if (!capturesOnly) moves.push(packMove(from, to, 0, 0));
        if (!keepsGoing) break;
        to += steps[i];
      }
    }
  }

  addPawnMoves(moves, from, capturesOnly) {
    const { board, turn } = this;
    const step = turn === WHITE ? 16 : -16;
    const isLastStep = rowOf(from) === (turn === WHITE ? 6 : 1);
    const isFirstStep = rowOf(from) === (turn === WHITE ? 1 : 6);
    const add = (to, flags) => {
      if (!isLastStep) {
        moves.push(packMove(from, to, 0, flags));
        return;
      }
      moves.push(packMove(from, to, QUEEN, flags));
      if (!capturesOnly) for (const type of [KNIGHT, ROOK, BISHOP]) moves.push(packMove(from, to, type, flags));
    };
    const ahead = from + step;
    if (!board[ahead] && (!capturesOnly || isLastStep)) {
      add(ahead, 0);
      if (isFirstStep && !board[ahead + step]) add(ahead + step, DOUBLE_STEP);
    }
    for (const to of [ahead - 1, ahead + 1]) {
      if (!isOnBoard(to)) continue;
      if (board[to]) {
        if (sideOf(board[to]) !== turn) add(to, CAPTURE);
      } else if (to === this.ep) {
        add(to, CAPTURE | EN_PASSANT);
      }
    }
  }

  addCastling(moves) {
    for (const { right, side, rook, empty, through } of CASTLES) {
      if (
        side === this.turn &&
        this.castle & right &&
        this.board[rook] === pieceCode(ROOK, side) &&
        empty.every(sq => !this.board[sq]) &&
        !through.some(sq => this.attacked(sq, side ^ 1))
      ) {
        moves.push(packMove(through[0], through[2], 0, CASTLING));
      }
    }
  }

  /** Plays a move. If it leaves the king in check, it's taken back and the answer is false. */
  make(move) {
    const { board, turn } = this;
    const from = moveFrom(move);
    const to = moveTo(move);
    const flags = moveFlags(move);
    const piece = board[from];
    const takenFrom = flags & EN_PASSANT ? to + (turn === WHITE ? -16 : 16) : to;
    const taken = board[takenFrom];
    this.remember(move, taken);

    if (taken) {
      board[takenFrom] = 0;
      this.toggle(PIECE_KEYS, taken * 128 + takenFrom);
    }
    this.movePiece(from, to, promotionOf(move) ? pieceCode(promotionOf(move), turn) : piece);
    if (flags & CASTLING) {
      const [rookFrom, rookTo] = castlingRook(from, to);
      this.movePiece(rookFrom, rookTo, board[rookFrom]);
    }
    if (typeOf(piece) === KING) this.kings[turn] = to;

    this.toggle(CASTLE_KEYS, this.castle);
    this.castle &= RIGHTS_KEPT[from] & RIGHTS_KEPT[to];
    this.toggle(CASTLE_KEYS, this.castle);
    this.half = typeOf(piece) === PAWN || taken ? 0 : this.half + 1;
    if (turn === BLACK) this.full++;
    this.passTurn(flags & DOUBLE_STEP ? (from + to) >> 1 : -1);

    if (this.inCheck(turn)) {
      this.unmake();
      return false;
    }
    return true;
  }

  /** Passes: the other side moves twice in a row. Not allowed in chess, but it shows what they are threatening. */
  makeNull() {
    this.remember(0, 0);
    this.half++;
    this.passTurn(-1);
  }

  remember(move, taken) {
    const { castle, ep, half, full, hashLow, hashHigh } = this;
    this.history.push({ move, taken, castle, ep, half, full, hashLow, hashHigh });
  }

  movePiece(from, to, becomes) {
    this.toggle(PIECE_KEYS, this.board[from] * 128 + from);
    this.toggle(PIECE_KEYS, becomes * 128 + to);
    this.board[from] = 0;
    this.board[to] = becomes;
  }

  passTurn(ep) {
    if (this.ep >= 0) this.toggle(PASSING_KEYS, this.ep);
    if (ep >= 0) this.toggle(PASSING_KEYS, ep);
    this.ep = ep;
    this.turn ^= 1;
    this.toggle(TURN_KEYS, 0);
  }

  /** Takes back the last move, or the last pass. */
  unmake() {
    const last = this.history.pop();
    this.castle = last.castle;
    this.ep = last.ep;
    this.half = last.half;
    this.full = last.full;
    this.hashLow = last.hashLow;
    this.hashHigh = last.hashHigh;
    this.turn ^= 1;
    if (!last.move) return;

    const { board, turn } = this;
    const from = moveFrom(last.move);
    const to = moveTo(last.move);
    const flags = moveFlags(last.move);
    board[from] = promotionOf(last.move) ? pieceCode(PAWN, turn) : board[to];
    board[to] = 0;
    if (last.taken) board[flags & EN_PASSANT ? to + (turn === WHITE ? -16 : 16) : to] = last.taken;
    if (flags & CASTLING) {
      const [rookFrom, rookTo] = castlingRook(from, to);
      board[rookFrom] = board[rookTo];
      board[rookTo] = 0;
    }
    if (typeOf(board[from]) === KING) this.kings[turn] = from;
  }

  /** The last move made, or 0 if there was none or it was a pass. */
  get lastMove() {
    return this.history.length ? this.history[this.history.length - 1].move : 0;
  }

  isLegal(move) {
    if (!this.make(move)) return false;
    this.unmake();
    return true;
  }

  legal() {
    return this.pieceMoves(false).filter(move => this.isLegal(move));
  }

  hasLegal() {
    return this.pieceMoves(false).some(move => this.isLegal(move));
  }

  /** How many times this position has been on the board. It can't have been there before the last capture or pawn move. */
  repCount() {
    const { history, hashLow, hashHigh, half } = this;
    let count = 1;
    for (let back = 2; back <= half && back <= history.length; back += 2) {
      const before = history[history.length - back];
      if (before.hashLow === hashLow && before.hashHigh === hashHigh) count++;
    }
    return count;
  }

  /** Whether neither side has enough left to give checkmate: at most one knight or bishop, or only bishops on one colour. */
  insufficient() {
    const others = SQUARES.filter(sq => this.board[sq] && typeOf(this.board[sq]) !== KING);
    if (others.some(sq => ![KNIGHT, BISHOP].includes(typeOf(this.board[sq])))) return false;
    const colours = new Set(others.map(sq => (rowOf(sq) + fileOf(sq)) & 1));
    return others.length <= 1 || (others.every(sq => typeOf(this.board[sq]) === BISHOP) && colours.size === 1);
  }

  /** @return {{over: boolean, result: string, reason: string}} The last two only when the game is over. */
  status() {
    const draw = reason => ({ over: true, result: '1/2-1/2', reason });
    if (!this.hasLegal()) {
      if (!this.inCheck()) return draw('stalemate');
      return { over: true, result: this.turn === WHITE ? '0-1' : '1-0', reason: 'checkmate' };
    }
    if (this.insufficient()) return draw('insufficient material');
    if (this.half >= 100) return draw('fifty-move rule');
    if (this.repCount() >= 3) return draw('threefold repetition');
    return { over: false };
  }

  /** The move the way it's written in books, like "Nf3" or "exd5". */
  san(move) {
    const text = this.sanWithoutCheck(move);
    this.make(move);
    let check = '';
    if (this.inCheck()) check = this.hasLegal() ? '+' : '#';
    this.unmake();
    return text + check;
  }

  sanWithoutCheck(move) {
    const from = moveFrom(move);
    const to = moveTo(move);
    const type = typeAt(this, from);
    if (isCastling(move)) return to > from ? 'O-O' : 'O-O-O';
    const target = (isCapture(move) ? 'x' : '') + squareName(to);
    if (type !== PAWN) return PIECE_LETTERS[type] + this.whichOne(move) + target;
    const promotion = promotionOf(move) ? `=${PIECE_LETTERS[promotionOf(move)]}` : '';
    return (isCapture(move) ? FILES[fileOf(from)] : '') + target + promotion;
  }

  /** When two pieces of the same type can go to the same square: the file, row or square of the one that moves. */
  whichOne(move) {
    const from = moveFrom(move);
    const others = this.legal()
      .filter(other => other !== move && moveTo(other) === moveTo(move))
      .map(moveFrom)
      .filter(sq => typeAt(this, sq) === typeAt(this, from));
    if (!others.length) return '';
    if (!others.some(sq => fileOf(sq) === fileOf(from))) return FILES[fileOf(from)];
    if (!others.some(sq => rowOf(sq) === rowOf(from))) return String(rowOf(from) + 1);
    return squareName(from);
  }

  /** The move as from and to, like "e2e4" or "e7e8q". The app uses this everywhere. */
  uci(move) {
    return squareName(moveFrom(move)) + squareName(moveTo(move)) + FEN_LETTERS[promotionOf(move)].trim();
  }

  /** The legal move for a text like "e2e4", or 0 if there's none. */
  fromUci(uci) {
    if (!uci) return 0;
    return this.legal().find(move => this.uci(move) === uci) || 0;
  }
}
