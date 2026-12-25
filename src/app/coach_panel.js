// The coach beside the board. It says one thing at a time, and the board always shows what you're reading about.
//
// A message has tabs. Each one is a question with its answer, and one of them is open. Some answers still have to be worked out by the
// engine, and some have several steps ("walks").

import { clamp } from '../coach/score.js';
import { escapeHtml } from '../coach/words.js';
import { $, $$, sleep } from './browser.js';
import { readingTime } from './clock.js';
import { buttonsFor } from './coach_buttons.js';
import { answerHTML, askBoxHTML, withPieceButtons } from './coach_html.js';
import { isActingOut, isShowing, jumpToStep, replaceDemo, showEarlier, startDemo, stopDemo } from './demo.js';
import { I } from './icons.js';

const isPhone = () => matchMedia('(max-width: 779px)').matches;

const NO_ANSWER = { html: "<p>I couldn't work that one out. Try asking about a move.</p>" };

export class CoachPanel {
  /**
   * @param {Element} element
   * @param {Board} board
   * @param {Object} options
   * @param {function(): number} options.getSide Your colour.
   * @param {function(): {pos: Position, last: ?Array<number>}} options.getPosition What the board shows when nothing is acted out.
   * @param {string} options.backLabel The button that puts the board back after moves were acted out.
   * @param {function(string, Object)} options.onButton You pressed a button that isn't about the message itself. Gets its action and
   *     the button's data.
   * @param {boolean=} options.hasClock The clock waits while something is acted out.
   * @param {function(): string=} options.getStory HTML about the last moves, shown under the buttons.
   * @param {function(Question): Promise<?Answer>=} options.answer Works out the answer to a question.
   * @param {function(string)=} options.onTyped You typed a question.
   * @param {function()=} options.onReading You opened something to read.
   * @param {function(): boolean=} options.isTrying The next move on the board is a question.
   * @param {function()=} options.onTryMove You pressed "Try a move".
   * @param {function()=} options.drawBadge Puts the verdict on your last move back on the board.
   */
  constructor(element, board, options) {
    const ignore = () => {};
    this.element = element;
    this.board = board;
    this.options = { getStory: () => '', onReading: ignore, drawBadge: ignore, ...options };
    this.message = null;
    this.fingerprint = ''; // of the message, to see whether a new one is any different
    this.openKey = ''; // the tab that's open
    this.opened = []; // the tabs you've opened so far
    this.openWay = null; // the way out that's on the board
    this.remembered = {}; // what was open in each message, by id
    this.autoplayId = 0; // goes up to stop what's playing by itself
    this.hasScrolled = false;
    element.addEventListener('click', event => this.onClick(event));
    element.addEventListener('submit', event => this.onSubmit(event));
    element.addEventListener('scroll', () => this.markIfMore());
    for (const event of ['wheel', 'touchmove']) {
      element.addEventListener(event, () => (this.hasScrolled = true), { passive: true });
    }
    new ResizeObserver(() => this.trimStory()).observe(element);
  }

  get tabs() {
    return (this.message && this.message.tabs) || [];
  }

  get tab() {
    return this.tabs.find(({ key }) => key === this.openKey) || null;
  }

  /** What the board shows: the answer you're reading, or one step of it. */
  get shown() {
    const { tab } = this;
    return tab?.walk ? tab.walk[tab.step] : tab;
  }

  // Messages

  /**
   * Shows a message. Nothing you're reading is redrawn for no reason: the same message keeps its open answer, its scroll position and
   * its picture on the board.
   * @param {Message} message
   * @param {string=} key The tab to open. Without it, the one you had open last time, or the first.
   */
  show(message, key) {
    const fingerprint = fingerprintOf(message);
    if (this.message?.id) {
      const { openKey, openWay } = this;
      this.remembered[this.message.id] = { openKey, openWay, scrollTop: this.element.scrollTop };
    }
    if (message.id && this.message?.id === message.id && fingerprint === this.fingerprint) {
      this.drawStory();
      return;
    }
    this.autoplayId++;
    if (isShowing(this)) replaceDemo();
    const before = (message.id && this.remembered[message.id]) || {};
    this.message = message;
    this.fingerprint = fingerprint;
    for (const tab of this.tabs) if (tab.walk) tab.step ??= 0;
    this.opened = [];
    this.openWay = null;
    this.hasScrolled = false;
    const wanted = [key, before.openKey, message.start, this.tabs[0]?.key];
    this.openKey = wanted.find(choice => choice && this.tabs.some(tab => tab.key === choice)) || '';
    this.draw();
    this.element.scrollTop = before.scrollTop || 0;
    this.showOnBoard();
    if (typeof before.openWay === 'number') this.showWay(before.openWay, { isStill: true });
  }

  /** Draws the same message again, because the pieces or something around it changed. */
  redraw() {
    if (!this.message) return;
    const { openWay } = this;
    this.drawInPlace();
    this.showOnBoard();
    if (openWay !== null) this.showWay(openWay, { isStill: true });
  }

  /** Forgets what was open in each message, for a new game. */
  forget() {
    this.remembered = {};
  }

  // Questions

  /** Opens a tab because you pressed it, and acts it out if there's something to act out. */
  open(key) {
    this.openTab(key);
    if (this.tab.walk) this.tab.step = 0;
    this.drawInPlace();
    this.scrollToAnswer();
    this.showOnBoard({ isAsked: true });
    this.workOut(this.tab);
  }

  /** Opens a tab without being asked, because you need to see this. */
  openByItself(key) {
    this.openTab(key);
    this.drawInPlace();
    this.showOnBoard({ isAsked: true, isAuto: true });
  }

  openTab(key) {
    this.autoplayId++;
    this.hasScrolled = false;
    replaceDemo();
    if (key !== this.openKey) this.opened.push(key);
    this.openKey = key;
    this.openWay = null;
  }

  /** A question in your own words, or a move you tried on the board. `opens` is set when it's one of the tabs that are already there. */
  ask(question) {
    if (!this.message) return;
    if (question.opens) {
      this.open(question.opens);
      return;
    }
    let tab = this.tabs.find(({ key }) => key === question.key);
    if (!tab) {
      tab = { key: question.key, weight: 0, ask: question, isFollowUp: true };
      (this.message.tabs ??= []).push(tab);
    }
    tab.title = question.title;
    this.open(tab.key);
  }

  /** Lets the engine look at what a question needs, and then shows the answer. */
  async workOut(tab) {
    if (!tab.ask || tab.isReady || tab.isBusy) return;
    tab.isBusy = true;
    const answer = (await this.options.answer(tab.ask).catch(logError)) || NO_ANSWER;
    tab.isBusy = false;
    const followUps = (answer.more || []).filter(Boolean);
    Object.assign(tab, answer, { isReady: true, step: 0, followUps: followUps.map(({ key }) => key) });
    if (!this.tabs.includes(tab)) return; // there's another message now
    for (const ask of followUps) {
      const { key, title, weight } = ask;
      if (!this.tabs.some(other => other.key === key)) {
        this.message.tabs.push({ key, title, weight, ask, isFollowUp: true });
      }
    }
    if (this.tab !== tab) return;
    this.drawInPlace({ isFresh: true });
    this.scrollToAnswer();
    this.showOnBoard({ isAsked: true });
    this.options.onReading();
  }

  goToStep(step) {
    const { tab } = this;
    if (!tab?.walk) return;
    this.autoplayId++;
    replaceDemo();
    tab.step = clamp(step, 0, tab.walk.length - 1);
    this.draw();
    this.keepInView($('.walk li:last-child', this.element));
    this.showOnBoard({ isAsked: true });
  }

  // Drawing the panel

  draw({ isFresh = false } = {}) {
    const { element, message, tab, tabs, options } = this;
    const side = options.getSide();
    const story = options.getStory();
    const storyRows = story.split('class="rw').length - 1;
    const focus = this.rememberFocus();
    element.className = `coach ${message.tone || 'calm'}`;
    const buttons = buttonsFor(message, tab, this.opened, { isPhone: isPhone(), storyRows }).map(
      ({ attribute, title, isMain }) => `<button class="btn ${isMain ? 'pri' : ''}" ${attribute}>${title}</button>`,
    );
    const foot = message.foot ? `<small>${message.foot}</small>` : '';
    const answer = tab ? answerHTML(tab, message.pos, side) : message.body || '';
    element.innerHTML = [
      `<h2>${withPieceButtons(escapeHtml(message.title), message.pos, side)}</h2>`,
      '<div class="pan" tabindex="-1">',
      tab && tab !== tabs[0] ? questionHTML(tab, tabs[0]) : '',
      `<div class="ans${isFresh ? ' fresh' : ''}">${answer}</div>`,
      '<div class="low">',
      buttons.length ? `<div class="acts">${buttons.join('')}${foot}</div>` : '',
      options.onTyped && message.askable ? askBoxHTML(options.isTrying()) : '',
      '</div></div>',
      `<div class="hd">${story}</div>`,
    ].join('');
    const body = $('.pan', element);
    if (!body.textContent.trim()) body.hidden = true;
    focus.restore();
    this.trimStory();
  }

  /** Draws without moving what you're reading. */
  drawInPlace(options) {
    const { scrollTop } = this.element;
    this.draw(options);
    this.element.scrollTop = scrollTop;
  }

  /** Drawing replaces everything, so this keeps what you're typing, and the button the keyboard is on. */
  rememberFocus() {
    const { element } = this;
    const focused = element.contains(document.activeElement) ? document.activeElement : null;
    const input = $('.askb input', element);
    const typed = input ? input.value : '';
    const wasTyping = !!input && focused === input;
    const key = focused && focused.dataset.k;
    return {
      restore() {
        const newInput = $('.askb input', element);
        if (newInput) newInput.value = typed;
        if (newInput && wasTyping) newInput.focus({ preventScroll: true });
        if (key) ($(`[data-k="${key}"]`, element) || $('.pan', element)).focus({ preventScroll: true });
      },
    };
  }

  drawStory() {
    const story = $('.hd', this.element);
    if (story) story.innerHTML = this.options.getStory();
  }

  /** Beside the board, a line about the last moves is shown whole or not at all, never cut in half. */
  trimStory() {
    const { element } = this;
    const rows = $$('.hd .rw', element).reverse();
    rows.forEach(row => (row.hidden = false));
    for (const row of isPhone() ? [] : rows) {
      if (element.scrollHeight - element.clientHeight < 6) break;
      row.hidden = true;
    }
    this.markIfMore();
  }

  /** Shows that there's more below. */
  markIfMore() {
    const { scrollHeight, clientHeight, scrollTop, classList } = this.element;
    classList.toggle('more', scrollHeight - clientHeight - scrollTop > 10);
  }

  get isScrollable() {
    return this.element.scrollHeight - this.element.clientHeight >= 10;
  }

  /** Brings the first line of a long answer up to where you can read it. */
  scrollToAnswer() {
    if (!this.isScrollable) return;
    const { element } = this;
    const distance = $('.pan', element).getBoundingClientRect().top - element.getBoundingClientRect().top - 8;
    if (distance > 0) element.scrollTop += distance;
  }

  /** Keeps the step that's being played in sight, unless you've scrolled somewhere yourself. */
  keepInView(part) {
    if (this.hasScrolled || !this.isScrollable) return;
    const { element } = this;
    const isSmall = element.clientHeight < 360;
    if (isSmall && !part.closest('.walk')) return; // on a phone there's only room for the words, and the board labels each step
    const panel = element.getBoundingClientRect();
    const buttons = $(isSmall ? '.acts' : '.low', element);
    const bottom = (buttons ? buttons.getBoundingClientRect().top : panel.bottom - 14) - 4;
    const box = part.getBoundingClientRect();
    if (box.bottom > bottom) {
      element.scrollTop += Math.min(box.bottom - bottom, box.top - panel.top - 8);
    } else if (box.top < panel.top) {
      element.scrollTop -= panel.top - box.top + 8;
    }
  }

  // The board

  /** Shows what the open answer is about. When you asked for it, it's acted out too. */
  showOnBoard({ isAsked = false, isAuto = false } = {}) {
    const { board, shown } = this;
    if (!board.pos) return;
    board.setNote();
    if (!shown) {
      board.setLines([]);
      this.setMarks([]);
      return;
    }
    if (shown.story && isAsked) {
      startDemo(this, shown, { isAuto });
      return;
    }
    if (shown.base && !shown.story) {
      showEarlier(this, shown);
      return;
    }
    this.showArrows();
    if (shown.story) return;
    if (shown.ways) {
      const strongest = shown.ways.findIndex(({ best }) => best);
      this.showWay(Math.max(0, strongest), { isStill: !isAsked });
    } else if (isAsked && shown.hint) {
      board.hint(shown.hint);
    }
  }

  /** The arrows and colours of the open answer. */
  showArrows() {
    const { board, shown } = this;
    if (!shown || (shown.base && !shown.story)) return;
    if (shown.story) {
      board.setLines(this.firstMoveOf(shown));
      this.setMarks([]);
      return;
    }
    board.setLines(shown.lines || []);
    this.setMarks(shown.marks || []);
    board.setNote(shown.note);
  }

  /** A story before it's acted out: only its first move. After a blunder was stopped, your own move comes before that. */
  firstMoveOf({ story, last }) {
    const { board } = this.options.getPosition().pos;
    const lines = [];
    if (this.message.isStopped && last && board[last[0]]) {
      lines.push({ from: last[0], to: last[1], who: 'you', soft: true });
    }
    const [first] = story.steps;
    const isThere = first && board[first.from] && board[first.from] === story.base.board[first.from];
    if (isThere) lines.push({ from: first.from, to: first.to, who: first.who });
    return lines;
  }

  setMarks(marks) {
    this.board.setMarks(marks);
    this.options.drawBadge();
  }

  /** Shows one of several moves to choose from. */
  showWay(index, { isStill = false } = {}) {
    const way = this.tab?.ways?.[index];
    if (!way) return;
    this.openWay = index;
    $$('[data-way]', this.element).forEach((button, i) => button.classList.toggle('on', i === index));
    const { moves } = way;
    this.board.setLines(moves.map(({ from, to }) => ({ from, to, who: 'you' })));
    this.setMarks([...new Set(moves.map(({ from }) => from))].map(square => [square, 'b']));
    if (!isStill) this.board.hintEach(moves);
  }

  /**
   * "Show me": the board acts it all out by itself, once, after you've had time to read. The words never change unless you press
   * something, and any touch stops it.
   */
  async autoplay() {
    const id = ++this.autoplayId;
    const isOver = () => this.autoplayId !== id || document.hidden;
    const start = this.tab;
    const tabWith = key => this.tabs.find(tab => tab.key === key);
    const acted = tabWith('next') || tabWith('show');
    await sleep(readingTime($('.ans', this.element).textContent));
    if (isOver()) return;
    if (acted?.story) {
      await new Promise(done => {
        startDemo(this, acted, { isAuto: true, onEnd: done });
      });
      if (isOver()) return;
      await sleep(400);
      if (isOver()) return;
    }
    const ways = tabWith('do')?.ways || [];
    const way = ways.find(({ best }) => best) || ways[0];
    if (way?.moves.length) {
      const [{ from, to }] = way.moves;
      this.board.setLines([...(start?.lines || []), { from, to, who: 'you' }]);
      this.board.hint({ from, to, text: way.best ? 'The strongest move' : way.title });
    } else if (start?.hint) {
      this.board.hint(start.hint);
    }
  }

  /** Stops what plays by itself. */
  stopAutoplay() {
    this.autoplayId++;
    this.board.hideHint();
  }

  // Buttons

  onSubmit(event) {
    event.preventDefault();
    const input = $('.askb input', this.element);
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    this.options.onTyped(text);
  }

  onClick(event) {
    const button = event.target.closest('button');
    if (!button || button.disabled || !this.element.contains(button)) return;
    const data = button.dataset;
    if (!data.act) this.options.onReading();
    const kind = Object.keys(data).find(name => name in this.whenPressed);
    if (kind) {
      this.whenPressed[kind](data[kind]);
    } else {
      this.options.onButton(data.act || '', data);
    }
  }

  /** What the buttons made by coach_html.js and coach_buttons.js do, by their data attribute. */
  whenPressed = {
    k: key => this.open(key),
    sq: square => this.board.pulse([Number(square)]),
    on: () => this.goToStep(this.tab.step + 1),
    walk: step => this.goToStep(Number(step)),
    try: () => this.options.onTryMove(),
    row: index => this.board.pulse(this.shown.plan.items[index].squares),
    hint: () => {
      this.autoplayId++;
      replaceDemo();
      this.showArrows();
      this.board.hint(this.shown.hint);
    },
    step: step => {
      this.autoplayId++;
      jumpToStep(this, this.shown, Number(step));
    },
    again: () => {
      this.autoplayId++;
      if (isActingOut()) {
        stopDemo();
      } else {
        startDemo(this, this.shown);
      }
    },
    way: index => {
      this.autoplayId++;
      replaceDemo();
      this.showWay(Number(index));
    },
  };
}

/** The question you've opened, with an arrow back to the first tab. */
function questionHTML(tab, first) {
  return `<h3 class="q"><button class="bk" data-k="${first.key}" title="Back" aria-label="Back">${I.back}</button><span>${tab.title}</span></h3>`;
}

/** Everything about a message that shows, apart from answers that are worked out later. */
function fingerprintOf({ id, title, tone, body, buttons, foot, tabs = [] }) {
  const shownOf = tab => [
    tab.key,
    tab.title,
    tab.ask ? '' : tab.html,
    tab.lead,
    tab.after,
    tab.tail,
    tab.story && tab.story.result,
    (tab.ways || []).map(way => way.title + way.sub + way.best),
  ];
  return JSON.stringify([id, title, tone, body, buttons, foot, tabs.map(shownOf)]);
}

function logError(error) {
  console.error(error);
  return null;
}
