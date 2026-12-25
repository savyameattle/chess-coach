// Chess words. Tap or hover a dotted word on the page for its meaning.

/** The first pattern that fits is used, so "half-open file" has to come before "open file". */
export const GLOSSARY = [
  {
    name: 'Discovered check',
    pattern: /discovered checks?/i,
    meaning: 'You move one piece out of the way and the piece behind it gives check.',
  },
  {
    name: 'Discovered attack',
    pattern: /discovered attacks?/i,
    meaning: 'You move one piece and uncover an attack by the piece behind it. Two threats at once.',
  },
  {
    name: 'Double check',
    pattern: /double checks?/i,
    meaning: 'Two pieces give check at once. The king must move; nothing can block both.',
  },
  {
    name: 'Removing the defender',
    pattern: /remov(?:ing|e) (?:the|a) defender/i,
    meaning: 'Capture or chase away the piece that guards something, then take what it was guarding.',
  },
  {
    name: 'Back-rank mate',
    pattern: /back-rank mates?/i,
    meaning: 'A rook or queen checkmates a king stuck behind its own pawns on the back row.',
  },
  {
    name: 'Blunder',
    pattern: /\bblunders?\b/i,
    meaning: 'A move that gives away a lot: usually a piece, or the game.',
  },
  {
    name: 'Miss',
    pattern: /\ba miss\b|\bmisses\b/i,
    meaning: 'There was something to win and you played another move. You lost nothing, but the chance went by.',
  },
  { name: 'Fork', pattern: /\bforks?\b/i, meaning: 'One piece attacks two things at once. They can only save one.' },
  {
    name: 'Pin',
    pattern: /\bpin(?:s|ned)?\b/i,
    meaning: "A piece can't move because a more valuable piece (often the king) is behind it.",
  },
  {
    name: 'Skewer',
    pattern: /\bskewers?\b/i,
    meaning: 'Like a pin in reverse: you attack a valuable piece, it moves, and you take the one behind it.',
  },
  {
    name: 'Half-open file',
    pattern: /half-open files?/i,
    meaning: 'A column with only enemy pawns on it. A rook there pushes against that pawn.',
  },
  {
    name: 'Open file',
    pattern: /\bopen (?:file|line)s?\b/i,
    meaning: 'A column with no pawns. A rook there can move all the way into their side.',
  },
  {
    name: 'Passed pawn',
    pattern: /\bpass(?:ed pawns?|ers?)\b/i,
    meaning:
      'A pawn with no enemy pawns in front of it or on the next columns. Nothing but pieces can stop it promoting.',
  },
  {
    name: 'Pawn break',
    pattern: /\bpawn breaks?\b/i,
    meaning: 'A pawn push that hits an enemy pawn to force open lines for your pieces.',
  },
  {
    name: 'Outpost',
    pattern: /\boutposts?\b/i,
    meaning: 'A square in their half that no enemy pawn can ever attack. A knight there is very strong.',
  },
  {
    name: 'Isolated pawn',
    pattern: /\bisolated pawns?\b/i,
    meaning: 'A pawn with no friendly pawns on the columns next to it. Hard to defend.',
  },
  {
    name: 'Connected rooks',
    pattern: /\bconnect(?:s|ed)? (?:the |your )?rooks\b/i,
    meaning:
      "Your rooks see each other with nothing between them: usually once minor pieces are out and you've castled.",
  },
  {
    name: 'Develop',
    pattern: /\bdevelop(?:s|ed|ing|ment)?\b/i,
    meaning: 'Move a knight or bishop off its starting square to a useful square, usually toward the centre.',
  },
  {
    name: 'Castle',
    pattern: /\bcastl(?:e|es|ed|ing)\b/i,
    meaning:
      'The king hops two squares toward a rook and the rook jumps over. Gets the king safe and the rook into play.',
  },
  { name: 'Minor piece', pattern: /\bminor pieces?\b/i, meaning: 'A knight or bishop (worth about 3 pawns).' },
  {
    name: 'Hanging',
    pattern: /\b(?:hanging|loose)\b/i,
    meaning: "A piece that isn't defended. It can be taken for free, and tactics usually aim at these.",
  },
  {
    name: 'Initiative',
    pattern: /\binitiative\b/i,
    meaning: "You're the one making threats, so your opponent keeps having to respond.",
  },
  {
    name: 'Opposition',
    pattern: /\bopposition\b/i,
    meaning:
      'In king endings, kings facing each other with one square between them. The side NOT to move wins the standoff.',
  },
  {
    name: 'Tactic',
    pattern: /\btactics?\b/i,
    meaning: 'A short forcing sequence (checks, captures, threats) that wins something.',
  },
  {
    name: 'Material',
    pattern: /\bmaterial\b/i,
    meaning: 'The pieces you have, counted in pawns: pawn 1, knight/bishop 3, rook 5, queen 9.',
  },
  {
    name: 'Middlegame',
    pattern: /\bmiddlegame\b/i,
    meaning: 'After the pieces are developed: the phase of plans and tactics.',
  },
  {
    name: 'Endgame',
    pattern: /\bendgames?\b/i,
    meaning: 'Few pieces left. Kings become fighters and pawns race to promote.',
  },
  {
    name: 'The centre',
    pattern: /\bcent(?:re|er)\b/i,
    meaning: 'The four middle squares (d4, e4, d5, e5). Pieces there reach the most squares.',
  },
  {
    name: 'Forcing moves',
    pattern: /\bforcing\b/i,
    meaning: 'Checks, captures and threats. Your opponent must answer them, so look at these first.',
  },
  {
    name: 'Accuracy',
    pattern: /\baccuracy\b/i,
    meaning:
      '100 means every move matched the engine. Each move scores lower the more winning chances it gave away; this is the average.',
  },
  {
    name: 'Engine',
    pattern: /\bengine(?:'s)?\b/i,
    meaning: 'The built-in chess program that checks every move. Its top choice is called the best move.',
  },
];
