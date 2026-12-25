// A board you can play on, with the mouse, a finger or the keyboard.

import * as chess from '../engine/index.js';
import { clamp } from '../coach/score.js';
import { BoardView } from './board_view.js';
import { $ } from './browser.js';
import { pieceSVG } from './look.js';

const PROMOTIONS = [
  { letter: 'q', type: chess.QUEEN },
  { letter: 'n', type: chess.KNIGHT },
  { letter: 'r', type: chess.ROOK },
  { letter: 'b', type: chess.BISHOP },
];

/** How far the arrow keys go, as [columns, rows]. */
const ARROW_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const DRAG_AFTER = 5; // pixels. Less than that is a shaky click

/** The legal moves of the piece on `square`, the way a board needs them. */
export function targetsFrom(pos, square) {
  return pos
    .legal()
    .filter(move => chess.moveFrom(move) === square)
    .map(move => ({
      to: chess.moveTo(move),
      uci: pos.uci(move),
      promotion: chess.promotionOf(move),
      isEnPassant: chess.isEnPassant(move),
    }));
}

export class Board extends BoardView {
  /**
   * @param {Element} element
   * @param {Object=} options
   * @param {boolean=} options.isInteractive You can move pieces.
   * @param {boolean=} options.canDraw You can draw arrows.
   * @param {function(number): boolean=} options.canMove Whether the pieces of this colour can be moved now.
   * @param {function(number): Array=} options.targetsFrom Where the piece on a square can go: see the function above.
   * @param {function(string)=} options.onMove You made a move, as "e2e4".
   * @param {function()=} options.onTouch You touched the board.
   * @param {function()=} options.onDraw You started an arrow.
   * @param {function(number, number, boolean)=} options.onIllegal You tried a move that isn't allowed: from, to, and whether you
   *     dragged the piece there.
   */
  constructor(element, options = {}) {
    super(element, options);
    const ignore = () => {};
    this.options = { onMove: ignore, onTouch: ignore, onDraw: ignore, onIllegal: ignore, ...options };
    this.isDrawMode = false; // the Arrows button is on, so a finger or the left button draws too
    this.drag = null;
    this.cursorAt = -1; // the square the keyboard is on
    element.addEventListener('pointerdown', event => this.onPointerDown(event));
    element.addEventListener('pointermove', event => this.onPointerMove(event));
    element.addEventListener('pointerup', event => this.onPointerUp(event));
    element.addEventListener('pointercancel', () => {
      this.drawing.cancel();
      this.dropBack();
    });
    element.addEventListener('contextmenu', event => {
      if (options.canDraw) event.preventDefault(); // the right button draws
    });
    if (this.isInteractive) this.wireKeyboard();
  }

  setPosition(pos, options) {
    super.setPosition(pos, options);
    this.drag = null;
  }

  setDrawMode(isOn) {
    this.isDrawMode = isOn;
    this.drawing.cancel();
    this.select(-1);
    this.element.classList.toggle('drawing', isOn);
  }

  /** Picks up the piece on a square and shows where it can go. -1 puts it down. */
  select(square) {
    this.selected = square;
    this.element.classList.toggle('held', square >= 0);
    this.targets = square >= 0 ? this.options.targetsFrom(square) : [];
    this.drawHighlights();
  }

  canPickUp(square) {
    if (!this.isInteractive || !this.pos) return false;
    const piece = this.pos.board[square];
    return !!piece && this.options.canMove(chess.sideOf(piece));
  }

  isTarget(square) {
    return this.targets.some(({ to }) => to === square);
  }

  /** Plays the selected piece to one of its targets. */
  playTo(square) {
    const choices = this.targets.filter(({ to }) => to === square);
    if (choices[0].promotion) {
      this.askPromotion(this.selected, square, choices);
      return;
    }
    this.select(-1);
    this.options.onMove(choices[0].uci);
  }

  /** A pawn has reached the last row: asks what it should become. */
  askPromotion(from, to, choices) {
    const [x, y] = this.xy(to);
    const side = chess.sideAt(this.pos, from);
    const buttons = PROMOTIONS.map(
      ({ letter, type }) =>
        `<button data-t="${letter}" aria-label="Promote to a ${chess.PIECE_NAMES[type]}">${pieceSVG(chess.pieceCode(type, side))}</button>`,
    );
    this.promotionMenu.innerHTML = `<div class="col" style="left:${x * 12.5}%;${y === 0 ? 'top:0' : 'bottom:0'}">${buttons.join('')}</div>`;
    this.promotionMenu.hidden = false;
    this.putBack(from);
    this.dragged = null;
    this.promotionMenu.onclick = event => {
      const button = event.target.closest('button');
      this.promotionMenu.hidden = true;
      this.select(-1);
      if (!button) return; // you pressed somewhere else, so the pawn stays where it was
      if (this.isInteractive) this.element.focus({ preventScroll: true });
      this.options.onMove(choices.find(({ uci }) => uci.endsWith(button.dataset.t)).uci);
    };
  }

  // The mouse, or a finger

  squareAt({ clientX, clientY }) {
    const box = this.element.getBoundingClientRect();
    const x = Math.floor(((clientX - box.left) / box.width) * 8);
    const y = Math.floor(((clientY - box.top) / box.height) * 8);
    return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : this.squareAtXY(x, y);
  }

  onPointerDown(event) {
    if (document.activeElement === this.element) this.element.blur(); // the arrow keys step through the game again
    this.cursor.hidden = true;
    const square = this.squareAt(event);
    if (this.drawing.current) {
      this.drawing.cancel(); // a second finger or button: never mind that arrow
      return;
    }
    if (this.isStartOfArrow(event, square)) {
      this.options.onDraw();
      this.drawing.begin(square, event.pointerId);
      this.followPointer(event);
      return;
    }
    if (event.button) return;
    const pieceSeen = this.pos && this.pos.board[square];
    this.hideHint();
    this.options.onTouch();
    const isPartOfMove = this.canPickUp(square) || this.isTarget(square);
    if (!this.drawing.isEmpty && square >= 0 && !isPartOfMove) this.drawing.erase();
    if (!this.isInteractive || !this.promotionMenu.hidden || square < 0) return;
    // You tapped a piece in a demo that isn't really there, so the tap only ends the demo.
    if (this.pos.board[square] !== pieceSeen) return;
    this.pressSquare(square, event);
  }

  isStartOfArrow(event, square) {
    if (!this.options.canDraw || !this.promotionMenu.hidden || this.drag || square < 0) return false;
    return this.isDrawMode || event.button === 2 || event.ctrlKey; // Control and a click is a right click on a Mac
  }

  pressSquare(square, event) {
    if (this.isTarget(square)) {
      this.playTo(square);
      return;
    }
    if (!this.canPickUp(square)) {
      if (this.selected >= 0) this.options.onIllegal(this.selected, square, false);
      this.select(-1);
      return;
    }
    const wasSelected = this.selected === square;
    this.select(square);
    this.drag = {
      square,
      wasSelected,
      element: this.elementOn(square),
      startX: event.clientX,
      startY: event.clientY,
      hasMoved: false,
    };
    this.followPointer(event);
  }

  /** Keeps getting the pointer's moves when it leaves the board. */
  followPointer(event) {
    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // It has already been let go.
    }
    event.preventDefault();
  }

  onPointerMove(event) {
    if (this.drawing.current) {
      this.drawing.extend(this.squareAt(event), event.pointerId);
      return;
    }
    const { drag } = this;
    if (!drag) return;
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.hasMoved && distance < DRAG_AFTER) return;
    drag.hasMoved = true;
    this.dragged = drag.element;
    const box = this.element.getBoundingClientRect();
    const size = box.width / 8;
    const x = ((event.clientX - box.left) / size - 0.5) * 100;
    const y = ((event.clientY - box.top) / size - 0.5) * 100;
    drag.element.classList.add('drag');
    drag.element.style.transform = `translate(${x}%,${y}%) scale(1.08)`;
  }

  onPointerUp(event) {
    if (this.drawing.current) {
      this.drawing.finish(event.pointerId);
      return;
    }
    const { drag } = this;
    if (!drag) return;
    if (!drag.hasMoved) {
      this.drag = null;
      if (drag.wasSelected) this.select(-1); // a second click on the same piece puts it down
      return;
    }
    const square = this.squareAt(event);
    if (this.isTarget(square)) {
      this.drag = null;
      this.playTo(square);
      return;
    }
    this.dropBack();
    if (square >= 0 && square !== drag.square) this.options.onIllegal(drag.square, square, true);
  }

  /** Puts the piece you're dragging back where it came from. */
  dropBack() {
    if (!this.drag) return;
    this.putBack(this.drag.square);
    this.drag = null;
    this.dragged = null;
  }

  putBack(square) {
    const element = this.elementOn(square);
    const [x, y] = this.xy(square);
    element.classList.remove('drag');
    element.style.transform = `translate(${x * 100}%,${y * 100}%)`;
  }

  // The keyboard

  wireKeyboard() {
    this.element.tabIndex = 0;
    this.element.setAttribute('role', 'application');
    this.element.setAttribute(
      'aria-label',
      'Chess board. Arrow keys go from square to square. Enter picks up a piece and puts it down.',
    );
    this.element.addEventListener('keydown', event => {
      if (!this.onKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
    });
    this.element.addEventListener('blur', () => (this.cursor.hidden = true));
  }

  /** Returns whether the key did something here. If not, the page can still use it. */
  onKey({ key, metaKey, ctrlKey, altKey }) {
    if (metaKey || ctrlKey || altKey || !this.pos) return false;
    if (!this.promotionMenu.hidden) {
      if (key === 'Escape') this.promotionMenu.click();
      return false;
    }
    // After a click the arrow keys still step through the game, so this waits for real keyboard focus.
    if (!this.element.matches(':focus-visible')) return false;
    if (ARROW_KEYS[key]) {
      this.moveCursor(ARROW_KEYS[key]);
      return true;
    }
    if (key === 'Escape' && this.selected >= 0) {
      this.select(-1);
      this.say('Put back');
      return true;
    }
    return (key === 'Enter' || key === ' ') && this.cursorAt >= 0 && this.pressCursor();
  }

  moveCursor([columns, rows]) {
    if (this.cursorAt < 0) {
      const kingsPawn = this.side ? 0x64 : 0x14;
      this.cursorAt = this.last ? this.last[1] : kingsPawn;
    } else {
      const [x, y] = this.xy(this.cursorAt);
      this.cursorAt = this.squareAtXY(clamp(x + columns, 0, 7), clamp(y + rows, 0, 7));
    }
    this.showCursor();
    this.say(this.describe(this.cursorAt) + (this.isTarget(this.cursorAt) ? '. You can move here' : ''));
  }

  pressCursor() {
    const square = this.cursorAt;
    this.hideHint();
    this.options.onTouch();
    if (this.isTarget(square)) {
      this.playTo(square);
      if (!this.promotionMenu.hidden) $('button', this.promotionMenu).focus();
    } else if (this.canPickUp(square) && square !== this.selected) {
      this.select(square);
      const names = [...new Set(this.targets.map(({ to }) => chess.squareName(to)))];
      const where = names.length ? ` picked up. It can go to ${names.join(', ')}` : ' has nowhere to go';
      this.say(this.describe(square) + where);
    } else if (this.selected >= 0) {
      if (square !== this.selected) this.options.onIllegal(this.selected, square, false);
      this.select(-1);
    } else {
      return false; // nothing to do here, so Enter can still mean "carry on"
    }
    this.showCursor();
    return true;
  }

  showCursor() {
    const [x, y] = this.xy(this.cursorAt);
    this.cursor.style.transform = `translate(${x * 100}%,${y * 100}%)`;
    this.cursor.hidden = false;
  }

  /** "e4, white pawn", for a screen reader. */
  describe(square) {
    const piece = this.pos.board[square];
    const name = piece
      ? `${chess.sideOf(piece) ? 'black' : 'white'} ${chess.PIECE_NAMES[chess.typeOf(piece)]}`
      : 'empty';
    return `${chess.squareName(square)}, ${name}`;
  }

  say(text) {
    this.spoken.textContent = text;
  }
}
