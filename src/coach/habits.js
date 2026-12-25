// Good habits and weak spots: what the app counts across your games, and which weak spot costs you most.

import { allRecords, average } from './report.js';
import { oneOrMany } from './words.js';

const sum = numbers => numbers.reduce((total, n) => total + n, 0);
const gamesCount = n => `${n} ${oneOrMany(n, 'game', 'games')}`;

/**
 * Things you can count and aim for. `isMet` is true, false, or null when the game can't tell, and `total` puts the
 * reports that could tell into a few words.
 */
export const HABITS = [
  {
    title: 'Leave nothing to be taken',
    detail: 'No piece of yours could be captured for free.',
    isMet: report => (report.moveCount < 6 ? null : report.tactics.hung === 0),
    total(reports) {
      const left = sum(reports.map(report => report.tactics.hung));
      return left ? `${left} ${oneOrMany(left, 'piece', 'pieces')} left in ${gamesCount(reports.length)}` : 'none left';
    },
  },
  {
    title: 'Knights and bishops out by move 10',
    detail: 'All four off their starting squares.',
    isMet: ({ development }) => (development.applies && development.atHome ? development.atHome.length === 0 : null),
    total(reports) {
      const out = average(reports.map(report => 4 - report.development.atHome.length));
      return `${reports.length > 1 ? 'usually ' : ''}${Math.round(out * 10) / 10} of 4`;
    },
  },
  {
    title: 'King castled by move 10',
    detail: 'Safe before the pawns in the middle get traded and lines open toward it.',
    isMet: ({ development }) =>
      development.applies ? development.castledOn !== null && development.castledOn <= 10 : null,
    total(reports) {
      return `${reports.filter(this.isMet).length} of ${gamesCount(reports.length)}`;
    },
  },
  {
    title: 'Take the chances you get',
    detail: 'When there was something to win, you won it.',
    isMet: ({ tactics }) => (tactics.found + tactics.missed ? tactics.missed === 0 : null),
    total(reports) {
      const found = sum(reports.map(report => report.tactics.found));
      const missed = sum(reports.map(report => report.tactics.missed));
      return `${found} of ${found + missed} taken`;
    },
  },
  {
    title: "Win when you're ahead",
    detail: 'Games where you were clearly winning at some point.',
    isMet: report => (report.endgame.wasWinning ? report.result === 'win' : null),
    total(reports) {
      return `${reports.filter(this.isMet).length} of ${reports.length} won`;
    },
  },
];

const hasFlag = (record, ...flags) => record.flags.some(flag => flags.includes(flag));

/**
 * What can cost you games. `goal` finishes "Your goal was to …", `describe` says how often it happened, and `matches`
 * says whether a move is an example of it.
 */
export const WEAK_SPOTS = [
  {
    id: 'hung',
    goal: 'leave nothing they can take for free',
    title: 'You leave pieces where they can be taken',
    describe: (n, games) =>
      `${n} ${oneOrMany(n, 'time', 'times')} in ${games} a piece of yours could just be captured.`,
    tip: 'Before you let go of a piece, ask: what does this move stop protecting, and what can they take?',
    matches: record => hasFlag(record, 'hung'),
  },
  {
    id: 'missed',
    goal: 'look at your own checks and captures first, every move',
    title: 'You walk past chances to win something',
    describe: (n, games) =>
      `${n} ${oneOrMany(n, 'time', 'times')} in ${games} there was something to win and you played another move.`,
    tip: 'Start every turn by looking at your own checks and captures.',
    matches: record => !hasFlag(record, 'hung') && hasFlag(record, 'missedTactic', 'missedWin', 'missedMate'),
  },
  {
    id: 'later',
    goal: 'look at what they could answer before you move',
    title: 'You lose something a move or two later',
    describe: (n, games) =>
      `${n} ${oneOrMany(n, 'move', 'moves')} in ${games} looked fine at first and lost something soon after.`,
    tip: 'After choosing a move, look at every check and capture they could answer with. Then decide.',
    matches: record => !hasFlag(record, 'hung') && hasFlag(record, 'deep', 'allowedTactic', 'allowedMate'),
  },
  {
    id: 'dev',
    goal: 'get both knights and both bishops out early',
    title: 'Your pieces stay at home',
    describe: (n, games) =>
      `${n} opening ${oneOrMany(n, 'move', 'moves')} in ${games} went elsewhere while a piece was still waiting to come out.`,
    tip: "Until both knights and both bishops are out and you've castled, every move should do one of those.",
    matches: record => hasFlag(record, 'underdev', 'queenEarly', 'flankPawn', 'repeatPiece') && record.loss >= 3,
  },
  {
    id: 'scared',
    goal: 'pull back only when a piece is really attacked',
    title: 'You pull back when nothing is attacking',
    describe: (n, games) =>
      `${n} ${oneOrMany(n, 'time', 'times')} in ${games} you moved a piece back although nothing was attacking it, and a more active move was clearly better.`,
    tip: 'Before you pull a piece back, ask: is it really attacked, and really unprotected? If not, leave it there.',
    matches: record => hasFlag(record, 'scared'),
  },
  {
    id: 'quiet',
    goal: 'look for an active move when nothing is in danger',
    title: 'You pick the cautious move',
    describe: (n, games) =>
      `${n} ${oneOrMany(n, 'time', 'times')} in ${games} you played something quiet when a more active move was clearly better.`,
    tip: 'When nothing of yours is in danger, look for a move that attacks something or pushes a pawn into their half.',
    matches: record => hasFlag(record, 'passive') && !hasFlag(record, 'scared') && record.loss >= 4,
  },
  {
    id: 'end',
    goal: 'bring your king out and push your pawns in the endgame',
    title: 'Mistakes cost you in the endgame',
    describe: (n, games) => `${n} costly ${oneOrMany(n, 'move', 'moves')} in ${games} came once few pieces were left.`,
    tip: 'Bring your king to the middle straight away and push any pawn that has no enemy pawn in its way.',
    matches: record => record.phase === 'endgame' && record.loss >= 7,
  },
  {
    id: 'plan',
    goal: 'give your laziest piece a better square when you have no plan',
    title: 'You lose your way once your pieces are out',
    describe: (n, games) =>
      `${n} middlegame ${oneOrMany(n, 'move', 'moves')} in ${games} made your position worse without losing anything. There was a more useful move each time.`,
    tip: 'No idea what to do? Find your laziest piece and give it a better square.',
    matches: record => record.phase === 'middlegame' && hasFlag(record, 'positional'),
  },
];

/**
 * The three weak spots that cost you most in these games, worst first. An example is a different move for each of them
 * if there is one, and one you really played rather than one the coach stopped.
 * @param {Array<Object>} games
 * @return {Array<{weakSpot: Object, hits: Array<{game: Object, record: MoveRecord}>, cost: number, example: Object}>}
 */
export function findWeakSpots(games) {
  const moves = games.flatMap(game => allRecords(game).map(record => ({ game, record })));
  const found = WEAK_SPOTS.map(weakSpot => {
    const hits = moves.filter(({ record }) => weakSpot.matches(record));
    return { weakSpot, hits, cost: sum(hits.map(({ record }) => Math.max(record.loss, 3))) };
  })
    .filter(({ hits }) => hits.length)
    .sort((a, b) => b.cost - a.cost);

  const used = new Set();
  const keyOf = ({ game, record }) => `${game.id} ${record.ply}`;
  for (const one of found) {
    const byCost = [...one.hits].sort((a, b) => !!a.record.caught - !!b.record.caught || b.record.loss - a.record.loss);
    one.example = byCost.find(hit => !used.has(keyOf(hit))) || one.hits[0];
    used.add(keyOf(one.example));
  }
  return found.slice(0, 3);
}

/**
 * What the examples of a weak spot have in common, and whether it's getting better. Says nothing when there are too few
 * to mean anything.
 */
export function moreAbout({ weakSpot, hits }, games) {
  return [whatTheyShare(weakSpot.id, hits), howItIsGoing(hits, games)].filter(Boolean).join(' ');
}

function whatTheyShare(id, hits) {
  const all = hits.length;
  const [piece, pieceCount] = mostCommon(
    hits.map(({ record }) => (id === 'hung' && record.hang ? record.hang.name : '')),
  );
  if (isMostOf(pieceCount, all)) {
    return pieceCount === all ? `It was a ${piece} every time.` : `${pieceCount} of the ${all} were ${piece}s.`;
  }
  if (['dev', 'end', 'plan'].includes(id)) return ''; // these only happen in one part of the game
  const [phase, phaseCount] = mostCommon(hits.map(({ record }) => record.phase));
  if (!isMostOf(phaseCount, all)) return '';
  return `${phaseCount === all ? 'All' : `${phaseCount} of the ${all}`} came in the ${phase}.`;
}

const isMostOf = (count, all) => all >= 3 && count >= 2 && count / all >= 0.5;

/** The word that comes up most, and how often. Empty ones don't count. */
function mostCommon(words) {
  const counts = new Map();
  for (const word of words.filter(Boolean)) counts.set(word, (counts.get(word) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0] || ['', 0];
}

/** Compares your last three games with the ones before. */
function howItIsGoing(hits, games) {
  if (games.length < 6) return '';
  const newest = games.slice(0, 3);
  const older = games.length - newest.length;
  const lately = hits.filter(hit => newest.includes(hit.game)).length;
  const before = hits.length - lately;
  const latelyPerGame = lately / newest.length;
  const beforePerGame = before / older;
  const numbers = `${lately} in your last 3 games, ${before} in the ${older} before.`;
  if (!lately && before >= 2) return 'None in your last 3 games, so this is getting better.';
  if (before && latelyPerGame <= beforePerGame * 0.6) return `Less often lately: ${numbers}`;
  if (lately >= 3 && latelyPerGame >= beforePerGame * 1.6) return `More often lately: ${numbers}`;
  return '';
}

export const lastGames = n => (n === 1 ? 'your last game' : `your last ${n} games`);
