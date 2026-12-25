// Turns your own mistakes into lessons: the position before the move, and the task to find a better one.

import { positionAt } from '../coach/lines.js';
import { shortNote } from '../coach/notes.js';
import { allRecords } from '../coach/report.js';
import { goodStory, isWin } from '../coach/stories.js';
import { capitalise, TACTIC_NAMES } from '../coach/words.js';
import { moveWordsAt, whenAndWho } from './game_words.js';
import { savedGames } from './history.js';

const WORTH_TRYING = ['miss', 'mistake', 'blunder'];
const TEACHES_SOMETHING = ['missedTactic', 'missedWin', 'missedMate', 'hung', 'allowedTactic'];

/** The latest mistakes in your saved games that make a good lesson. */
export const mistakesToFix = (most = 6) =>
  savedGames()
    .flatMap(game => allRecords(game).map(record => ({ game, record })))
    .filter(
      ({ record: { cls, flags } }) =>
        WORTH_TRYING.includes(cls) && flags.some(flag => TEACHES_SOMETHING.includes(flag)),
    )
    .slice(0, most);

/** The lesson for one mistake, in the same shape as the ones in coach/lessons.js. */
export function lessonFromMistake(game, record) {
  const note = capitalise(shortNote(game, record));
  const better = goodStory(game, record);
  const isWinning = !!better && isWin(better);
  let done = record.whyB ? `${capitalise(record.whyB)}.` : '';
  if (isWinning) done = better.mate ? 'It leads to checkmate.' : better.result;
  return {
    id: `m-${game.id}-${record.ply}`,
    fen: positionAt(game.fen0, game.moves.slice(0, record.ply)).fen(),
    steps: 1,
    title: `A better move than ${moveWordsAt(game, record)}`,
    note: `${note}.`,
    prompt: `${note}. Find the better move.`,
    learn: whatToLookFor(record, isWinning),
    done,
    isOwn: true,
    from: whenAndWho(game, record),
  };
}

function whatToLookFor({ flags, mB: [trick], whyB }, isWinning) {
  if (flags.includes('missedMate')) return 'Look for checkmate. Try every check first.';
  if (trick) return `Look for ${TACTIC_NAMES[trick.type]}.`;
  if (isWinning) return 'Look for a way to win something. For each move, ask what you could take after it.';
  if (flags.includes('hung')) return 'Look for a move that leaves nothing of yours to be taken.';
  if (whyB) return `Look for a move that does this: ${whyB}.`;
  return 'Look for your least useful piece, and give it something to do.';
}
