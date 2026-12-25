// The questions about this turn: which ones to offer, and working out their answers.
//
// The questions are made once for each position, so what you've already asked stays answered. While you're still reading, the engine
// already looks into the likeliest ones, so their answers are there when you ask.

import { positionAt } from '../coach/lines.js';
import { addQuestions } from '../coach/questions.js';
import { ANALYSIS_MS, clamp } from '../coach/score.js';
import { sleep, store } from './browser.js';
import { isTheirs, isYourTurn, opponent } from './current_game.js';
import { GUIDE_ME, settings } from './settings.js';
import { game, gameVersion } from './state.js';
import { askEngine } from './worker.js';

const OFFERED = 3; // how many of the likeliest questions count as offered to you, and are prepared
const PREPARE_AFTER = 500; // ms

/** Everything src/coach needs to answer a question about this turn, or null when it isn't your turn or nothing is known yet. */
export function questionContext() {
  if (!game.advice || !isYourTurn()) return null;
  const { fen0, moves, userColor, level, recs, opp } = game;
  const last = moves.length - 1;
  return {
    fen0,
    moves: [...moves],
    pos: positionAt(fen0, moves),
    side: userColor,
    analysis: game.advice.analysis,
    level,
    name: opponent().name,
    theirMove: last >= 0 && isTheirs(last) ? opp[last] : null,
    opp,
    recs,
    review: settings.help < GUIDE_ME, // you want to find the moves yourself, but explaining theirs doesn't give yours away
  };
}

/** Adds the questions you may have to the message about this turn. */
export function addPredictedQuestions(message) {
  const { advice } = game;
  if (advice.questions) {
    for (const tab of message.tabs) {
      const { title, weight } = advice.fixedTabs[tab.key] || {};
      Object.assign(tab, { title: title || tab.title, weight: weight || 0 });
    }
    const isNew = ({ key }) => !message.tabs.some(tab => tab.key === key);
    message.tabs.push(...advice.questions.filter(isNew));
    message.askable = true;
    return message;
  }
  const count = message.tabs.length;
  addQuestions(message, questionContext(), interestIn);
  const fixed = message.tabs.slice(0, count).map(({ key, title, weight }) => [key, { title, weight }]);
  advice.fixedTabs = Object.fromEntries(fixed);
  advice.questions = message.tabs.slice(count);
  const offered = [...advice.questions].sort((a, b) => b.weight - a.weight).slice(0, OFFERED);
  for (const { ask } of offered) countQuestion(ask.kind, 'shown');
  prepareAnswers(offered);
  return message;
}

async function prepareAnswers(tabs) {
  const version = gameVersion;
  const moveCount = game.moves.length;
  await sleep(PREPARE_AFTER);
  for (const { ask } of tabs) {
    if (version !== gameVersion || !isYourTurn() || game.moves.length !== moveCount) return;
    await lookFor(ask); // one at a time, so your own question never waits long
  }
}

/** Works out the answer to a question. Returns null if the engine couldn't look at what it needs. */
export async function answerQuestion(question) {
  countQuestion(question.kind, 'asked');
  const looks = await lookFor(question);
  if (looks.some(look => !look || look.error)) return null;
  const answer = question.make(looks);
  if (answer && question.game) {
    for (const next of answer.more || []) Object.assign(next, { moves: question.moves, game: question.game });
  }
  return answer;
}

const looksIntoOldGames = new WeakMap(); // the same as `game.looked`, for games you're looking back at

/** Lets the engine look at every position a question needs. Each one is only looked at once. */
function lookFor({ need = [], game: about = game, moves = about.moves }) {
  let looked = about.looked;
  if (!looked) {
    if (!looksIntoOldGames.has(about)) looksIntoOldGames.set(about, {});
    looked = looksIntoOldGames.get(about);
  }
  return Promise.all(
    need.map(({ before = 0, pass, after }) => {
      let fen = about.fen0;
      let line = moves.slice(0, moves.length - before);
      if (pass) {
        const pos = positionAt(fen, line);
        pos.makeNull();
        fen = pos.fen();
        line = [];
      }
      line = [...line, ...after];
      return (looked[fen + line.join()] ??= askEngine('line', fen, line, { timeMs: ANALYSIS_MS }));
    }),
  );
}

// Questions you ask a lot move up, and ones you keep passing over move down a little.

const ASKED_KEY = 'asks';

function interestIn(kind) {
  const count = store.get(ASKED_KEY, {})[kind];
  if (!count) return 1;
  return clamp(1 + 0.12 * count.asked - 0.015 * (count.shown - count.asked), 0.75, 1.5);
}

/** `what` is 'asked' or 'shown'. */
function countQuestion(kind, what) {
  if (!kind) return;
  const counts = store.get(ASKED_KEY, {});
  const count = (counts[kind] ??= { asked: 0, shown: 0 });
  count[what]++;
  if (count.asked + count.shown > 60) {
    // Halving keeps it about what you've asked lately.
    count.asked /= 2;
    count.shown /= 2;
  }
  store.set(ASKED_KEY, counts);
}
