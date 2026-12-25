// The lessons: tactics to find, and positions to play out. Positions are written in FEN, the standard one-line notation for a chess position.

export const PUZZLES = [
  {
    id: 'fork-n',
    motif: 'fork',
    title: 'Knight fork',
    fen: 'r3k3/pp3ppp/8/1N6/8/8/PPP2PPP/4K3 w - - 0 1',
    steps: 2,
    prompt: 'White to move. One knight jump attacks two things at once.',
    learn:
      "A fork is one piece attacking two things at once. They can only move one, so you take the other. A knight's jump can't be blocked, so look for a square where it would hit two of their king, queen and rooks.",
  },
  {
    id: 'fork-p',
    motif: 'fork',
    title: 'Pawn fork',
    fen: '6k1/ppp2ppp/8/2n1n3/8/3P4/PPP3PP/R5K1 w - - 0 1',
    steps: 2,
    prompt: 'White to move. A pawn can win a knight here.',
    learn:
      "A pawn can attack two pieces that stand in the same row with one square between them. It's worth only 1 point, so even if they take it after you win a piece, you come out ahead. Make sure they can't just take the pawn first.",
  },
  {
    id: 'fork-q',
    motif: 'fork',
    title: 'Queen double attack',
    fen: '6k1/pp4pp/8/8/1b6/8/PP3PPP/3Q2K1 w - - 0 1',
    steps: 2,
    prompt: 'White to move. Give check and attack an unprotected piece at the same time.',
    learn:
      'They have to answer the check first, so they have no time to save the other piece. It works when nothing protects that piece, so look for unprotected pieces before you look for checks.',
  },
  {
    id: 'pin',
    motif: 'pin',
    title: 'Pin to the king',
    fen: '6k1/6pp/4q3/8/8/1P6/5PPP/5BK1 w - - 0 1',
    steps: 2,
    prompt: 'White to move. The black queen is lined up with its own king.',
    learn:
      "You attack a piece, and something more valuable stands right behind it. If the front piece leaves the line, you take the one behind. When that's the king, leaving the line isn't even legal.",
  },
  {
    id: 'skewer',
    motif: 'skewer',
    title: 'Skewer',
    fen: '4q3/8/2k5/8/8/8/5PPP/3B2K1 w - - 0 1',
    steps: 2,
    prompt: 'White to move. King and queen share a diagonal.',
    learn:
      "You attack the more valuable piece, and another one stands right behind it. The front piece has to move, and then you take the one behind. It's a pin the other way round.",
  },
  {
    id: 'disc',
    motif: 'discovered',
    title: 'Discovered attack',
    fen: '3k3q/pp6/8/8/3N4/8/1B3PPP/6K1 w - - 0 1',
    steps: 2,
    prompt: 'White to move. Your bishop is aimed at the queen: something is in the way.',
    learn:
      'When one piece moves away, the piece behind it suddenly attacks along that line. If the piece that moved gives check too, they have to deal with the check, and you take the other thing.',
  },
  {
    id: 'dcheck',
    motif: 'discheck',
    title: 'Discovered check',
    fen: '8/6pk/8/2q5/4N3/8/5PPP/1B4K1 w - - 0 1',
    steps: 1,
    prompt: 'White to move. The bishop on b1 is aimed at the king.',
    learn:
      "The piece behind gives the check, so the piece that moves is free to take something. They have to answer the check first, so they often can't take it back.",
  },
  {
    id: 'backrank',
    motif: 'backrank',
    title: 'Back-rank mate',
    fen: '6k1/1q3ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    steps: 1,
    prompt: 'White to move. The black king is boxed in by its own pawns.',
    learn:
      'Three pawns that never moved protect the king from the front, but they also block its way out. A rook or queen on the last row is then checkmate. To stop this happening to you, push one of those pawns a square (h3 or g3) so your king has a way out.',
  },
  {
    id: 'defender',
    motif: 'defender',
    title: 'Remove the defender',
    fen: '6k1/pp1b1ppp/5n2/6B1/8/8/PPP2PPP/3R2K1 w - - 0 1',
    steps: 2,
    prompt: 'White to move. Only one piece protects their bishop on d7.',
    learn:
      'If only one piece protects something, take that protector or chase it away. Then nothing protects the piece behind it, and you can take it.',
  },
];

export const PRACTICE = [
  {
    id: 'pr-mid',
    goal: 'Everything is out. Find a plan.',
    title: 'After development: now what?',
    fen: 'r4rk1/pp2qppp/2nbbn2/8/8/2NBBN2/PP3PPP/R2Q1RK1 w - - 0 12',
    blurb:
      'Everything is developed and the centre is open. Find a plan: rooks go to columns with no pawns, and knights and bishops go where they reach more squares.',
  },
  {
    id: 'pr-pawn',
    goal: 'Turn your extra pawn into a win.',
    title: 'Win with an extra pawn',
    fen: '8/5pkp/6p1/8/3P4/4K1P1/5P1P/8 w - - 0 40',
    blurb: "You're one pawn up. Use your king and that pawn to win.",
  },
  {
    id: 'pr-kp',
    goal: 'Get your pawn to the last row.',
    title: 'King and pawn vs king',
    fen: '8/8/3k4/8/3K4/8/3P4/8 w - - 0 1',
    blurb:
      "You have one pawn and need to make it a queen. Walk your king in front of it first, so their king can't block the way.",
  },
  {
    id: 'pr-q',
    goal: 'Checkmate with king and queen.',
    title: 'Checkmate with king and queen',
    fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    blurb:
      "Push their king to the edge by keeping your queen a knight's jump away from it, then bring your king to help. If they have no legal move and aren't in check, it's a draw, so always leave a move.",
  },
  {
    id: 'pr-r',
    goal: 'Checkmate with king and rook.',
    title: 'Checkmate with king and rook',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    blurb:
      "The rook blocks a whole row, so their king can't cross it. Bring your king up, push theirs back one row at a time, and finish at the edge.",
  },
  {
    id: 'pr-att',
    goal: 'Break through to the castled king.',
    title: 'Attack the castled king',
    fen: 'r1bq1rk1/pp2bppp/2n1pn2/3p2B1/3P4/2NBPN2/PP3PPP/R2QK2R w KQ - 0 9',
    blurb:
      'Your pieces point at the black king. Castle, bring your queen and knight closer, and look for a way to open the pawns in front of it.',
  },
];
