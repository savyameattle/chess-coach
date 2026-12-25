// A goal for each game: to stop doing the thing that has cost you most lately.

import { findWeakSpots, WEAK_SPOTS } from '../coach/habits.js';
import { recentGames } from './history.js';

/** The habit with this id, from coach/habits.js. */
export const goalWithId = id => WEAK_SPOTS.find(weakSpot => weakSpot.id === id);

/** The id of the habit to work on now, or null when nothing keeps happening. */
export function currentGoal() {
  const recent = recentGames();
  if (recent.length < 2) return null;
  const [worst] = findWeakSpots(recent);
  return worst && worst.hits.length >= 2 ? worst.weakSpot.id : null;
}
