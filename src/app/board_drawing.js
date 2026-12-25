// Your own arrows and circles on the board, for planning. The coach never reads or changes them.

import { arrowSVG } from './board_shapes.js';

export class Drawing {
  /** `xy` turns a square into [column, row] on the screen. */
  constructor(layer, xy) {
    this.layer = layer;
    this.xy = xy;
    this.shapes = []; // { from, to }. The same square twice is a circle
    this.current = null; // the one you're drawing now, with the id of the finger or mouse
    this.beforeMove = []; // what was there before the last move
  }

  get isEmpty() {
    return !this.shapes.length;
  }

  begin(square, pointerId) {
    this.current = { from: square, to: square, pointerId };
    this.draw();
  }

  /** `square` is -1 when you're outside the board. */
  extend(square, pointerId) {
    if (pointerId !== this.current.pointerId || square === this.current.to) return;
    this.current.to = square;
    this.draw();
  }

  /** Drawing the same thing again rubs it out. Letting go outside the board draws nothing. */
  finish(pointerId) {
    if (pointerId !== this.current.pointerId) return;
    const { from, to } = this.current;
    this.current = null;
    const others = this.shapes.filter(shape => shape.from !== from || shape.to !== to);
    const isNew = others.length === this.shapes.length;
    this.shapes = isNew && to >= 0 ? [...others, { from, to }] : others;
    this.draw();
  }

  cancel() {
    if (!this.current) return;
    this.current = null;
    this.draw();
  }

  erase() {
    this.current = null;
    this.shapes = [];
    this.draw();
  }

  /**
   * A move was played. If you had drawn it, that arrow is done and the rest of the plan stays. If you did something else, the plan is
   * over.
   */
  afterMove(from, to, isYours) {
    this.beforeMove = this.shapes;
    const left = this.shapes.filter(shape => shape.from !== from || shape.to !== to);
    const wasPlanned = left.length < this.shapes.length;
    if (isYours && !wasPlanned) {
      this.erase();
      return;
    }
    this.shapes = left;
    this.draw();
  }

  /** The move was taken back, so the plan comes back too. */
  restore() {
    this.shapes = this.beforeMove;
    this.draw();
  }

  draw() {
    const all = this.current && this.current.to >= 0 ? [...this.shapes, this.current] : this.shapes;
    this.layer.innerHTML = all.map(shape => this.shapeSVG(shape)).join('');
  }

  shapeSVG({ from, to }) {
    if (from !== to) return arrowSVG(this.xy(from), this.xy(to), 'pen');
    const [x, y] = this.xy(from);
    return `<circle class="pen" cx="${x * 100 + 50}" cy="${y * 100 + 50}" r="45"/>`;
  }
}
