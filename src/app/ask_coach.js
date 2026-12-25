// Asking the coach something: in your own words, or by trying a move on the board.

import * as chess from '../engine/index.js';
import { positionAfter } from '../coach/lines.js';
import { asYouSaid } from '../coach/typed_question.js';
import { understand } from '../coach/understand.js';
import { ifThey } from '../coach/what_next.js';
import { whyNot } from '../coach/why_not.js';
import { moveWords, uncapitalise } from '../coach/words.js';
import { positionIfYouPassed, setTryMode } from './board_modes.js';
import { questionContext } from './coach_answers.js';
import { coach, game, pos } from './state.js';

const RUDE = /\b(?:suck|stupid|dumb|useless|trash|garbage|hate|worst|idiot|bad coach|wtf|bs|bullshit)\b/i;
const SORRY = "<p>Fair enough. If something I said looks wrong, tell me which move and I'll check it again.</p>";
const NOT_UNDERSTOOD =
  '<p>I didn\'t understand that. Try asking about a move, like "Why not take the knight?" or "What if their queen takes my rook?" You can also ask "What should I do?", "What do they want?" or "Who\'s winning?"</p>';

export function askTyped(text) {
  const context = questionContext();
  if (!context) return;
  setTryMode(false);
  const unknown = {
    key: `huh${text}`,
    title: asYouSaid(text),
    make: () => ({ html: RUDE.test(text) ? SORRY : NOT_UNDERSTOOD }),
  };
  coach.ask(understand(text, context, coach.message) || unknown);
}

/** Asks about a move you made on the board while "Try a move" was on. */
export function askAboutMove(uci) {
  const context = questionContext();
  setTryMode(false);
  if (!context) return;
  const isYourPiece = chess.sideAt(pos, chess.parseSquare(uci.slice(0, 2))) === game.userColor;
  coach.ask(isYourPiece ? yourMoveQuestion(uci, context) : theirMoveQuestion(uci, context));
}

const yourMoveQuestion = (uci, context) => ({
  key: `me${uci}`,
  kind: 'tried',
  title: `What about ${uncapitalise(moveWords(pos, pos.fromUci(uci)))}?`,
  need: [{ after: [uci] }],
  make: ([look]) => whyNot(context, uci, look),
});

function theirMoveQuestion(uci, context) {
  // It's about what they could do after your best move, unless that move stops it.
  const best = context.analysis.move;
  const from = chess.parseSquare(uci.slice(0, 2));
  const next = positionAfter(pos, [best]);
  const isStillPossible = next && next.board[from] === pos.board[from] && next.fromUci(uci);
  const passed = positionIfYouPassed();
  return {
    key: `they${uci}`,
    kind: 'tried',
    title: `What if they play ${uncapitalise(moveWords(passed, passed.fromUci(uci)))}?`,
    need: [isStillPossible ? { after: [best, uci] } : { pass: true, after: [uci] }],
    make: ([look]) => ifThey(context, isStillPossible ? [best] : null, uci, look),
  };
}
