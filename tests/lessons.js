// Lessons: the engine solves each one. The best move must clearly improve your position, and use the idea the lesson is named after.
const solve = fen => chess.job({ kind: 'search', fen, moves: [], opts: { timeMs: 900 } });

for (const puzzle of PUZZLES) {
  const answer = solve(puzzle.fen);
  const position = new chess.Position(puzzle.fen);
  const move = position.fromUci(answer.move);
  const ideas = (chess.motifs(position, move) || []).map(m => m.type);
  const gain = answer.score - chess.evaluate(position);
  check(gain > 150, puzzle.title, `the best move only gains ${gain}`, position);
  check(
    ideas.includes(puzzle.motif),
    puzzle.title,
    `the best move is ${position.san(move)}, which is: ` + (ideas.join(', ') || 'nothing special'),
    position,
  );
}

for (const practice of PRACTICE) {
  check(solve(practice.fen).score > 0, practice.title, 'you should start ahead', new chess.Position(practice.fen));
}
finish();
