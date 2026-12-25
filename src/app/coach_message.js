// Decides what the coach says at this point of the game. The words themselves come from src/coach.

import * as chess from '../engine/index.js';
import { stopMessage } from '../coach/blunders.js';
import { SLIPS } from '../coach/grades.js';
import { feedbackMessage, theirMoveMessage } from '../coach/move_messages.js';
import { dangers, realAttackers } from '../coach/position.js';
import { addLookBackQuestions } from '../coach/questions.js';
import { mindMessage } from '../coach/their_move.js';
import { turnMessage } from '../coach/turn_message.js';
import { escapeHtml, pieceOn } from '../coach/words.js';
import { addPredictedQuestions } from './coach_answers.js';
import { ABOUT_PRACTICE, canUndo, isTheirs, isYourTurn, opponent } from './current_game.js';
import { dots3 } from './icons.js';
import { resultMessage } from './result_message.js';
import { GUIDE_ME, JUST_PLAY, settings, SHOW_ME, WARN_ME } from './settings.js';
import { game, pos } from './state.js';

/** @return {Message} */
export function messageNow() {
  const ply = game.viewing ?? game.explaining;
  if (ply === ABOUT_PRACTICE) return practiceMessage();
  if (ply !== null) return ply < 0 ? startMessage() : lookBackMessage(ply);
  if (game.over) return { id: `end${game.id}${!!game.report}`, ...resultMessage() };
  if (game.stopped) return stoppedMessage();
  if (game.wait !== null) return waitingMessage();
  if (!isYourTurn()) return { ...shortMessage('think', `${opponent().name} is thinking`), isBrief: true };
  if (settings.help === JUST_PLAY && !wantsHint()) return quietMessage();
  if (!game.advice) return { ...shortMessage('read', 'Your move', `Looking at the position ${dots3}`), isBrief: true };
  return yourTurnMessage();
}

const wantsHint = () => game.hintAt === game.moves.length;

/** Every message gets an id, so the same one keeps what you had open in it: see CoachPanel.show. */
const idFor = kind => `${kind}${game.id}:${game.moves.length}${game.moves.at(-1) || ''}`;

function shortMessage(kind, title, text = '', buttons = []) {
  return { id: idFor(kind), tone: 'calm', title, body: text ? `<p>${text}</p>` : '', buttons };
}

function practiceMessage() {
  const { title, blurb } = game.practice;
  const back = { act: 'now', label: 'Back to your move', isMain: true };
  return shortMessage('goal', title, escapeHtml(blurb), [back]);
}

const startMessage = () => shortMessage('p', 'The starting position', 'Step through with the arrows.');

/** About a move you've gone back to, or asked about while the board stays where it is. */
function lookBackMessage(ply) {
  const record = game.recs[ply];
  const isOnBoard = game.viewing !== null || ply === game.moves.length - 1;
  const message = aboutMove(ply, record);
  message.id = idFor((game.viewing === null ? 's' : 'v') + ply);
  if (isOnBoard) {
    for (const tab of message.tabs) if (tab.key === 'why' || tab.key === 'what') delete tab.base;
  }
  if (game.viewing !== null) return message;
  let back = 'the game';
  if (game.over) back = 'the result';
  if (isYourTurn()) back = 'your move';
  message.buttons = [{ act: 'now', label: `Back to ${back}`, isMain: true }, ...(message.buttons || [])];
  const isLastOfYours = game.moves.length <= ply + 2;
  if (record && SLIPS.includes(record.cls) && isLastOfYours && canUndo()) message.buttons.push(UNDO);
  return message;
}

const UNDO = { act: 'undo', label: 'Undo this move' };

function aboutMove(ply, record) {
  if (record) return addLookBackQuestions(feedbackMessage(game, record, game.caught[ply]), game, ply, record);
  if (!isTheirs(ply)) return theirMoveMessage(game, ply, 'You');
  const isLast = game.viewing === null && ply === game.moves.length - 1;
  return addLookBackQuestions(mindMessage(game, ply, game.opp[ply], isLast), game, ply);
}

function stoppedMessage() {
  const { tries, uci } = game.stopped;
  const message = stopMessage(game, game.stopped, settings.help === SHOW_ME);
  return { ...message, id: idFor(`stop${tries}${uci}`) };
}

/** Your mistake has the stage to itself until you say so. */
function waitingMessage() {
  const message = aboutMove(game.wait, game.recs[game.wait]);
  for (const tab of message.tabs) if (tab.key === 'why') delete tab.base; // the board is already there
  return {
    ...message,
    id: idFor('w'),
    buttons: [{ act: 'go', label: 'Carry on', isMain: true }, ...(canUndo() ? [UNDO] : [])],
    foot: `${opponent().name} waits until you're done.`,
  };
}

const quietMessage = () =>
  shortMessage('quiet', 'Your move', "I'll stay quiet unless you ask.", [{ act: 'peek', label: 'Give me a hint' }]);

function yourTurnMessage() {
  const { fen0, moves, userColor, advice } = game;
  // With the most help you see the strongest move. One step below that, a few moves to choose from.
  const best = settings.help === SHOW_ME || (settings.help === GUIDE_ME && 'ways');
  const message = addPredictedQuestions(turnMessage(fen0, moves, userColor, advice.analysis, best));
  message.id = idFor(`turn${best}`);
  const isOnlyWarning = settings.help === WARN_ME && message.tone !== 'danger' && !wantsHint();
  return isOnlyWarning ? noDangerMessage(message) : message;
}

/** With "Warn me" there's a warning or this. It still mentions small things that can be taken. */
function noDangerMessage({ loose }) {
  const them = game.userColor ^ 1;
  const couldTake = (by, square) => `their ${pieceOn(pos, by)} could take your ${pieceOn(pos, square)}.`;
  const attackersOf = square => realAttackers(pos, square, them);
  const pawn = dangers(pos, game.userColor).find(
    square => chess.typeAt(pos, square) === chess.PAWN && attackersOf(square).length,
  );
  let title = 'No threats to deal with';
  let text = "Your move. I'll speak up when something is in danger.";
  if (loose) {
    title = 'Your move';
    text = `Keep in mind: ${couldTake(loose.by, loose.sq)}`;
  } else if (pawn !== undefined) {
    title = 'Nothing big in danger';
    text = `One small thing: ${couldTake(attackersOf(pawn)[0], pawn)}`;
  }
  return { ...shortMessage('warn', title, text, [{ act: 'peek', label: 'What should I do?' }]), askable: true };
}
