// "What can I take?"

import * as chess from '../engine/index.js';
import { lineGain } from './lines.js';
import { andList, capitalise, moveWords, nameAt, paragraphs, takenPiece, uncapitalise } from './words.js';

const FREE = 90; // hundredths of a pawn: this much or more counts as winning something
const EVEN = -60; // losing less than this is a trade

/** The best capture on each square, the best of all first: { move, square, gain }. */
function captures({ pos, analysis }) {
  const bySquare = new Map();
  for (const move of pos.legal().filter(chess.isCapture)) {
    const square = chess.moveTo(move);
    const gain = chess.captureGain(pos, chess.moveFrom(move), square, chess.isEnPassant(move));
    const found = bySquare.get(square);
    if (!found || gain > found.gain) bySquare.set(square, { move, square, gain });
  }
  const best = pos.fromUci(analysis.move);
  const suggested = chess.isCapture(best) && bySquare.get(chess.moveTo(best));
  if (suggested) suggested.move = best; // name the piece the suggestion uses
  return [...bySquare.values()].sort((a, b) => b.gain - a.gain);
}

/** What looks free on its own square can still lose something elsewhere, so the engine looks at these first. */
const toCheck = context =>
  captures(context)
    .filter(({ move, gain }) => gain > EVEN && context.pos.uci(move) !== context.analysis.move)
    .slice(0, 3);

/** @return {Question} */
export const whatToTakeQuestion = typed =>
  typed.about(
    toCheck(typed.context).map(({ move }) => ({ after: [typed.context.pos.uci(move)] })),
    results => whatToTake(typed.context, results, typed.message.title),
  );

function whatToTake(context, results, headline) {
  const { pos, side, analysis } = context;
  const all = captures(context);
  const losing = toCheck(context)
    .filter((capture, i) => {
      const { score, pv } = results[i];
      const line = [pos.uci(capture.move), ...(pv || [])].slice(0, 6);
      return -score < analysis.score - 150 && lineGain(pos, line, side, 6) < 1;
    })
    .map(({ square }) => square);
  const sound = all.filter(({ square, gain }) => gain > EVEN && !losing.includes(square));
  const found = {
    all,
    free: sound.filter(({ gain }) => gain >= FREE),
    even: sound.filter(({ gain }) => gain < FREE),
    trap: all.find(({ square, gain }) => gain >= FREE && losing.includes(square)),
  };
  return {
    html: paragraphs(...takingText(context, found, headline)),
    lines: sound.slice(0, 4).map(({ move, square }) => ({ from: chess.moveFrom(move), to: square, who: 'you' })),
  };
}

function takingText({ pos, analysis }, { all, free, even, trap }, headline) {
  const best = pos.fromUci(analysis.move);
  const bestWords = uncapitalise(moveWords(pos, best));
  if (!all.length) return ['Nothing. None of your pieces can take anything right now.'];

  const target = ({ move }) => `their ${takenPiece(pos, move)}`;
  const taker = ({ move }) => nameAt(pos, chess.moveFrom(move));
  const listed = list => andList(list.map(capture => `${target(capture)} with your ${taker(capture)}`));
  const say = [];
  if (free.length) say.push(`You can win ${listed(free.slice(0, 3))}.`);
  else if (even.length && !trap) say.push('Nothing for free.');
  if (trap) {
    say.push(
      `${capitalise(target(trap))} looks free, but if your ${taker(trap)} takes it, you lose more than you win.`,
    );
  }
  if (even.length) say.push(`You could ${free.length ? 'also ' : ''}trade by taking ${listed(even.slice(0, 2))}.`);

  const listedMoves = [...free, ...even].map(({ move }) => move);
  if (listedMoves.includes(best)) {
    if (listedMoves.length > 1) say.push(`The best of them is ${bestWords}.`);
  } else if (listedMoves.length) {
    say.push(`But ${bestWords} is better than that.`);
  } else if (chess.isCapture(best)) {
    say.push('Nothing for free.', `Play ${bestWords}.`);
  } else if (!trap && /^You can (win|get)/.test(headline)) {
    say.push(
      `Not by taking something right away. But ${uncapitalise(headline)} in a few moves. Start with ${bestWords}.`,
    );
  } else {
    if (!trap) say.push('Nothing worth taking. Anything you could take costs you more than it wins.');
    say.push(`Play ${bestWords} instead.`);
  }
  return say;
}
