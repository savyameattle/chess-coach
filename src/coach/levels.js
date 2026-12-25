// The six opponents: how far each one looks, and how often it slips.

/**
 * @typedef {Object} Level
 * @property {number} id 1 to 6, from the weakest to the strongest.
 * @property {string} name
 * @property {string} strength
 * @property {string} blurb
 * @property {string} mode How it chooses. 'pick' gives every move a score and picks one, often not the best. 'best' plays the best.
 * @property {number} depth How many moves ahead it looks, counting both sides.
 * @property {number=} time For 'best': the most it may think, in ms.
 * @property {number=} careless How often it plays something without thinking, 0 to 1.
 * @property {number=} spread How much worse than the best its picks can be. 100 is about a pawn.
 * @property {number} pace How long it takes for its moves. 1 is average.
 * @property {number} vary How much that differs from move to move.
 * @property {number} sees How many moves ahead the coach says it sees.
 * @property {string} sight The same in words.
 * @property {string} tempo How fast it plays, in words.
 */

export const LEVELS = [
  {
    id: 1,
    name: 'Wren',
    strength: 'Newcomer',
    blurb: 'Just learned the rules. Gives something away every other move.',
    mode: 'pick',
    depth: 1,
    careless: 0.28,
    spread: 230,
    pace: 0.6,
    vary: 0.75,
    sees: 1,
    sight: 'only looks at the move itself and what can be taken right after it.',
    tempo: 'Moves fast, often without looking.',
  },
  {
    id: 2,
    name: 'Juniper',
    strength: 'Beginner',
    blurb: 'Knows the basics. Gives something away about every third move.',
    mode: 'pick',
    depth: 1,
    careless: 0.13,
    spread: 130,
    pace: 0.8,
    vary: 0.65,
    sees: 1,
    sight: 'only looks at the move itself and what can be taken right after it.',
    tempo: 'Moves fairly quickly.',
  },
  {
    id: 3,
    name: 'Marlow',
    strength: 'Casual',
    blurb: 'Sees simple threats. Blunders about once in five moves.',
    mode: 'pick',
    depth: 2,
    careless: 0.085,
    spread: 95,
    pace: 0.95,
    vary: 0.55,
    sees: 2,
    sight: 'looks at their own move and your reply, and no further.',
    tempo: 'Takes an average amount of time.',
  },
  {
    id: 4,
    name: 'Ingrid',
    strength: 'Steady',
    blurb: 'Takes what you leave unprotected. Blunders about once in eight moves.',
    mode: 'pick',
    depth: 3,
    careless: 0.06,
    spread: 80,
    pace: 1.1,
    vary: 0.5,
    sees: 3,
    sight: 'looks at their move, your reply and their next move, and no further.',
    tempo: 'Takes time over hard moves.',
  },
  {
    id: 5,
    name: 'Vesper',
    strength: 'Strong',
    blurb: 'Punishes most mistakes. Blunders about twice a game.',
    mode: 'pick',
    depth: 4,
    careless: 0.03,
    spread: 50,
    pace: 1,
    vary: 0.45,
    sees: 4,
    sight: 'looks two moves ahead for each of you.',
    tempo: 'Quick on easy moves, slow on hard ones.',
  },
  {
    id: 6,
    name: 'Atlas',
    strength: 'Full strength',
    blurb: "Very strong. Doesn't give anything away.",
    mode: 'best',
    time: 1400,
    depth: 64,
    pace: 0.9,
    vary: 0.4,
    sees: 10,
    sight: 'looks as far ahead as they can in a second or so, often five moves or more.',
    tempo: 'Uses the clock well.',
  },
];

/** "Marlow looks at their own move and your reply, and no further." */
export const sightLine = level => `${level.name} ${level.sight}`;

export const opponentOf = game => LEVELS[game.level - 1];
