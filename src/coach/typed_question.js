// A question you typed: its words, what they name, and the ways to answer it.

import * as chess from '../engine/index.js';
import { turnQuestions } from './questions.js';
import { ownerIn, pieceIn, squaresIn, tidy } from './read_text.js';
import { capitalise, escapeHtml, paragraphs } from './words.js';

const THEM =
  /\b(?:they|them|their|theirs|he|him|his|she|her|hers|opponent|enemy|bot|computer|black|white|wren|juniper|marlow|ingrid|vesper|atlas)\b/;

// People also call the opponent "it": "why did it leave the bishop", "what if it takes my rook"
const IT_AS_OPPONENT =
  /\bits\b|\b(?:did|didn'?t|does|doesn'?t|would|wouldn'?t|will|won'?t|could|couldn'?t|can|can'?t|has|hasn'?t|if|when|because|but) it (?:not |just |even |really |then |still )*(?:leave|left|move|play|take|took|capture|let|give|gave|save|protect|defend|attack|castle|see|miss|want|trade|check|sacrifice|go|went|put|retreat|run|block|bring|push|ignore|forget|blunder|mess|think|do that|not)/;

const YES_OR_NO =
  /^\s*(?:so |but |and |wait |ok |hey )*(?:is|are|am|can|can'?t|could|do|does|did|will|would|should|isn'?t|aren'?t|won'?t|any)\b/;

const QUESTION_START =
  /^(?:why|what|whats|who|whos|whose|how|hows|can|cant|could|should|shall|may|is|isnt|are|arent|am|was|wasnt|were|do|dont i|does|did|didnt|will|wont|would|have i|has|where|wheres|which|when|any)\b/i;

/** Your question the way it's shown back to you. */
export function asYouSaid(text) {
  const shown = capitalise(String(text).trim().slice(0, 160)).replace(/\bi\b(?=$|[ '’])/g, 'I');
  const needsMark = QUESTION_START.test(shown) && !/[?.!]$/.test(shown);
  return escapeHtml(shown) + (needsMark ? '?' : '');
}

export class TypedQuestion {
  /**
   * @param {string} text
   * @param {Context} context
   * @param {Message} message What the coach has on screen.
   */
  constructor(text, context, message) {
    this.text = String(text);
    this.context = context;
    this.message = { title: '', tabs: [], ...message };
    this.words = tidy(text);
    this.title = asYouSaid(text);
    this.piece = pieceIn(this.words);
    [this.square = null] = squaresIn(this.words);
    this.owner = ownerIn(this.words);
    this.isAboutThem = THEM.test(this.words) || IT_AS_OPPONENT.test(this.words);
    this.isAboutYou = /\b(?:i|me|my|we|our|mine)\b/.test(this.words);
    this.readyQuestions = turnQuestions(context);
  }

  says(pattern) {
    return pattern.test(this.words);
  }

  /**
   * "Is it safe?" and "Is it in danger?" are opposite questions, so the same "yes" would mean opposite things.
   * Returns what "yes" means: 'safe', 'danger', or '' if it isn't a yes or no question.
   */
  get yesMeans() {
    if (!this.says(YES_OR_NO)) return '';
    return this.says(/\b(?:safe|protected|defended|okay|ok|fine|covered)\b/) ? 'safe' : 'danger';
  }

  /**
   * A question about the position, with the same `need` and `make` as in questions.js.
   * @param {Array<Object>} need
   * @param {function(Array<Object>): Answer} make
   * @return {Question}
   */
  about(need, make) {
    return { key: `typed${this.words}`, kind: 'typed', title: this.title, weight: 99, need, make };
  }

  /** A question with a fixed answer. */
  say(...sentences) {
    return this.about([], () => ({ html: paragraphs(...sentences) }));
  }

  /** For when `side` doesn't have the piece the question is about. */
  sayNoSuchPiece(side) {
    const who = side === this.context.side ? 'You' : 'They';
    const where = this.square === null ? 'any more' : `on ${chess.squareName(this.square)}`;
    return this.say(`${who} don't have a ${chess.PIECE_NAMES[this.piece]} ${where}.`);
  }

  /** The question the coach already had, if it did, in your words. */
  ready(key) {
    const question = this.readyQuestions.find(other => other.key === key);
    return question ? { ...question, title: this.title } : null;
  }

  /** Opens something that is already on screen. */
  open(key) {
    return this.message.tabs.some(tab => tab.key === key) ? { opens: key } : null;
  }
}
