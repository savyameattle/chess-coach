// The board on the screen: the pieces, and everything that can be shown on top of them. board.js adds the mouse and the keyboard.

import * as chess from '../engine/index.js';
import { boardBadgeHTML } from './badges.js';
import { emptyBoardSVG } from './board_art.js';
import { Drawing } from './board_drawing.js';
import { arrowSVG, labelHTML } from './board_shapes.js';
import { pieceSVG, themeNow } from './look.js';

const LAYERS = `<svg class="bd-base" viewBox="0 0 800 800" preserveAspectRatio="none" aria-hidden="true"></svg><div class="bd-hl"></div><svg class="bd-arrows" viewBox="0 0 800 800" aria-hidden="true"></svg><div class="bd-pcs"></div><svg class="bd-draw" viewBox="0 0 800 800" aria-hidden="true"></svg><div class="bd-tag" aria-hidden="true"></div><div class="bd-bub" aria-hidden="true"></div><div class="bd-promo" hidden></div><div class="bd-cur" hidden></div><div class="unseen" role="status"></div>`;

const at = (x, y) => `left:${x * 12.5}%;top:${y * 12.5}%`;
const moveTo = (x, y) => `translate(${x * 100}%,${y * 100}%)`;

/**
 * @typedef {Object} Line An arrow the coach shows.
 * @property {number} from
 * @property {number} to
 * @property {string} who 'you' or 'they', which decides the colour.
 * @property {boolean=} soft It only supports what's going on, so it's thinner.
 */

export class BoardView {
  constructor(element, { isInteractive = false } = {}) {
    this.element = element;
    this.isInteractive = isInteractive;
    this.side = chess.WHITE; // the colour at the bottom
    this.pos = null;
    this.pieces = []; // what's on the screen: { element, square, piece }
    this.last = null; // the squares of the last move
    this.selected = -1; // the piece you've picked up
    this.targets = []; // where it can go: { to, uci, promotion, isEnPassant }
    this.marks = []; // squares to colour in: [square, kind]
    this.lines = [];
    this.isDemo = false; // moves are being acted out, so what's on the board isn't the game
    this.dragged = null; // the element of the piece you're dragging
    this.hinted = null; // the see-through piece of a hint
    element.classList.add('bd');
    element.innerHTML = LAYERS;
    [
      this.baseLayer,
      this.highlightLayer,
      this.lineLayer,
      this.pieceLayer,
      this.drawingLayer,
      this.badgeLayer,
      this.labelLayer,
      this.promotionMenu,
      this.cursor,
      this.spoken,
    ] = element.children;
    this.drawing = new Drawing(this.drawingLayer, square => this.xy(square));
    this.applyTheme();
  }

  /** Draws the board again in the colours and pieces you've chosen now. */
  applyTheme() {
    const theme = themeNow();
    this.baseLayer.innerHTML = emptyBoardSVG(theme, this.side, { hasCoordinates: true, isSmall: false });
    this.setColour('--dot', theme.dot);
    this.setColour('--lm', theme.lastMove);
    if (this.pos) this.setPosition(this.pos, { last: this.last, isInstant: true, isRebuilt: true });
    this.drawing.draw();
  }

  setColour(name, colour) {
    if (colour) {
      this.element.style.setProperty(name, colour);
    } else {
      this.element.style.removeProperty(name);
    }
  }

  /** Turns the board, so this colour is at the bottom. */
  setSide(side) {
    if (side === this.side) return;
    this.side = side;
    this.applyTheme();
  }

  /** Where a square is on the screen: [column, row] from the top left. */
  xy(square) {
    const file = chess.fileOf(square);
    const row = chess.rowOf(square);
    return this.side ? [7 - file, row] : [file, 7 - row];
  }

  squareAtXY(x, y) {
    return this.side ? y * 16 + (7 - x) : (7 - y) * 16 + x;
  }

  /**
   * Shows a position. The pieces slide to where they belong.
   *
   * @param {Position} pos
   * @param {Object=} options
   * @param {?Array<number>=} options.last The squares of the last move.
   * @param {boolean=} options.isInstant Without sliding.
   * @param {boolean=} options.isRebuilt Draws every piece again, for when the set of pieces has changed.
   */
  setPosition(pos, { last = null, isInstant = false, isRebuilt = false } = {}) {
    this.hideHint();
    this.setNote();
    this.setBadge(-1);
    if (!this.isDemo) this.setLines([]);
    this.pos = pos.clone();
    this.last = last;
    this.selected = -1;
    this.targets = [];
    this.element.classList.remove('held');
    if (isRebuilt) {
      this.pieceLayer.innerHTML = '';
      this.pieces = [];
    }
    if (isInstant) this.pieceLayer.classList.add('noanim');
    this.placePieces();
    this.dragged = null;
    this.promotionMenu.hidden = true;
    this.drawHighlights();
    this.element.classList.toggle('can', this.isInteractive);
  }

  placePieces() {
    this.matchPieces();
    for (const { element, square } of this.pieces) {
      if (element === this.dragged) {
        element.classList.remove('drag');
        this.pieceLayer.classList.add('noanim'); // you've already moved it there yourself
      }
      element.style.transform = moveTo(...this.xy(square));
    }
    if (!this.pieceLayer.classList.contains('noanim')) return;
    void this.pieceLayer.offsetWidth; // makes the browser place them before sliding is switched on again
    requestAnimationFrame(() => this.pieceLayer.classList.remove('noanim'));
  }

  /** Finds a piece on the screen for each one in the position. Only what's left over appears or fades out. */
  matchPieces() {
    const unused = new Set(this.pieces);
    const matched = [];
    const use = shown => {
      if (!shown) return false;
      unused.delete(shown);
      matched.push(shown);
      return true;
    };
    let wanted = [];
    chess.forEachPiece(this.pos, (square, piece) => wanted.push({ square, piece }));
    wanted = wanted.filter(
      ({ square, piece }) => !use([...unused].find(shown => shown.square === square && shown.piece === piece)),
    );
    wanted = wanted.filter(({ square, piece }) => {
      const moved = nearest(
        [...unused].filter(shown => shown.piece === piece),
        square,
      );
      if (moved) moved.square = square;
      return !use(moved);
    });
    for (const { element } of unused) {
      element.classList.add('out');
      setTimeout(() => element.remove(), 220);
    }
    this.pieces = matched.concat(wanted.map(({ square, piece }) => this.addPiece(square, piece)));
  }

  addPiece(square, piece) {
    const element = document.createElement('div');
    element.className = 'pc';
    element.innerHTML = pieceSVG(piece);
    this.pieceLayer.appendChild(element);
    return { element, square, piece };
  }

  elementOn(square) {
    return this.pieces.find(shown => shown.square === square)?.element;
  }

  setMarks(marks) {
    this.marks = marks;
    this.drawHighlights();
  }

  drawHighlights() {
    if (!this.pos) return;
    const cells = [];
    const add = (square, kind) => cells.push(`<div class="${kind}" style="${at(...this.xy(square))}"></div>`);
    for (const square of this.last || []) if (!this.marks.some(([marked]) => marked === square)) add(square, 'lm');
    for (const [square, kind] of this.marks) add(square, `mk-${kind}`);
    if (this.pos.inCheck()) add(this.pos.kings[this.pos.turn], 'chk');
    if (this.selected >= 0) add(this.selected, 'sel');
    const seen = new Set(); // a pawn that reaches the last row has four moves to the same square
    for (const { to, isEnPassant } of this.targets) {
      if (!seen.has(to)) add(to, this.pos.board[to] || isEnPassant ? 'cap' : 'dot');
      seen.add(to);
    }
    this.highlightLayer.innerHTML = cells.join('');
  }

  /** @param {Array<Line>} lines */
  setLines(lines) {
    this.lines = lines;
    if (this.isDemo) return;
    const softFirst = [...lines].sort((a, b) => !!b.soft - !!a.soft); // so the main ones end up on top
    this.lineLayer.innerHTML = softFirst.map(line => this.arrow(line)).join('');
  }

  arrow({ from, to, who, soft }) {
    return arrowSVG(this.xy(from), this.xy(to), who, soft);
  }

  /** Puts a few words on the square the coach is talking about. */
  setNote(note) {
    if (this.isDemo || this.hinted) return;
    if (!note) {
      this.labelLayer.innerHTML = '';
      return;
    }
    const line = this.lines.find(({ to }) => to === note.sq);
    this.setLabel({ text: note.text, who: note.who, square: note.sq, from: line?.from });
  }

  setLabel({ text, who, number, square, from = square }) {
    const pieces = chess.SQUARES.filter(taken => this.pos.board[taken]).map(taken => this.xy(taken));
    const label = { text, who, number, square: this.xy(square), arrowFrom: this.xy(from), pieces };
    this.labelLayer.innerHTML = labelHTML(label, this.element.clientWidth || 600);
  }

  /** The verdict on a move, on the corner of its square. -1 takes it away. */
  setBadge(square, grade) {
    if (square < 0) {
      this.badgeLayer.innerHTML = '';
      return;
    }
    const [x, y] = this.xy(square);
    this.badgeLayer.innerHTML = boardBadgeHTML(grade, Math.min(x + 0.94, 7.8) * 12.5, Math.max(y + 0.06, 0.2) * 12.5);
  }

  /** Makes some squares light up for a moment. */
  pulse(squares) {
    const box = document.createElement('div');
    box.className = 'bd-pulse';
    box.innerHTML = squares.map(square => `<i style="${at(...this.xy(square))}"></i>`).join('');
    this.element.appendChild(box);
    setTimeout(() => box.remove(), 1500);
  }

  // Acting moves out. The board is dimmed, and the pieces that move are see-through, to show that none of it has happened.

  /** Dims the board and goes to where the story starts. */
  startDemo(pos, last) {
    this.isDemo = true;
    this.element.classList.add('demo');
    this.showInDemo(pos, last);
    this.lineLayer.innerHTML = '';
    this.labelLayer.innerHTML = '';
  }

  /** Shows one move. `pos` is the position after it. */
  showStep(pos, { from, to, who, short }, number) {
    this.showInDemo(pos, null, { isKeepingGhosts: true });
    this.pieces.forEach(({ element }) => element.classList.remove('now'));
    this.elementOn(to)?.classList.add('gh', 'now', who);
    const start = `<div class="g0 ${who}" style="${at(...this.xy(from))}"></div>`;
    const end = `<div class="g1 ${who}" style="${at(...this.xy(to))}"></div>`;
    this.highlightLayer.innerHTML = start + end;
    this.lineLayer.innerHTML = this.arrow({ from, to, who });
    this.setLabel({ text: short, who, number, square: to, from });
  }

  showInDemo(pos, last, { isKeepingGhosts = false } = {}) {
    if (!isKeepingGhosts) this.clearGhosts();
    const { marks } = this;
    this.marks = [];
    this.setPosition(pos, { last });
    this.marks = marks;
  }

  /** Goes back to a real position. */
  endDemo(pos, last) {
    if (!this.isDemo) return;
    this.isDemo = false;
    this.element.classList.remove('demo');
    this.clearGhosts();
    this.setPosition(pos, { last });
  }

  clearGhosts() {
    this.pieces.forEach(({ element }) => element.classList.remove('gh', 'now', 'you', 'they'));
  }

  // Hints: a see-through copy of a piece slides to where it could go. Nothing else changes, and you can move at any time.

  hint({ from, to, text = '' }, { isBrief = false } = {}) {
    this.removeHint();
    const piece = this.pos.board[from];
    if (!piece || this.isDemo) return;
    const element = document.createElement('div');
    element.className = isBrief ? 'pc sg once' : 'pc sg';
    element.innerHTML = pieceSVG(piece);
    element.style.setProperty('--a', moveTo(...this.xy(from)));
    element.style.setProperty('--b', moveTo(...this.xy(to)));
    this.pieceLayer.appendChild(element);
    this.hinted = element;
    if (text) this.setLabel({ text, who: 'you', square: to, from });
    this.hintTimer = setTimeout(() => this.removeHint(), isBrief ? 1700 : 5200);
  }

  /** Slides to each square an idea could use, one after the other. A single move is shown twice. */
  hintEach(moves) {
    clearTimeout(this.nextHintTimer);
    let shown = 0;
    const showNext = () => {
      if (shown >= Math.max(moves.length, 2)) return;
      this.hint({ ...moves[shown % moves.length], text: '' }, { isBrief: true });
      shown++;
      this.nextHintTimer = setTimeout(showNext, 1750);
    };
    showNext();
  }

  hideHint() {
    clearTimeout(this.nextHintTimer);
    this.removeHint();
  }

  removeHint() {
    if (!this.hinted) return;
    clearTimeout(this.hintTimer);
    this.hinted.remove();
    this.hinted = null;
    if (!this.isDemo) this.labelLayer.innerHTML = '';
  }
}

/** Of these pieces on the screen, the one closest to `square`. */
function nearest(shownPieces, square) {
  const distance = shown =>
    Math.abs(chess.rowOf(shown.square) - chess.rowOf(square)) +
    Math.abs(chess.fileOf(shown.square) - chess.fileOf(square));
  return shownPieces.reduce((best, shown) => (best && distance(best) <= distance(shown) ? best : shown), undefined);
}
