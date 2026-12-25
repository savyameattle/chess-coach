// Judging your moves: a miss is a chance you didn't take, a mistake or a blunder costs you something. Also the opponents, and the words on the buttons.
const judge = (fen, uci) => {
  const before = chess.job({ kind: 'search', fen, moves: [], opts: { timeMs: 400 } });
  const after = chess.job({ kind: 'line', fen, moves: [uci], opts: { timeMs: 400 } });
  return buildRecord(fen, [], uci, before, after, { moveNo: 5 });
};
const expectGrade = (what, fen, uci, want) => {
  const r = judge(fen, uci);
  check(
    want.includes(r.cls),
    what,
    `${uci} is called ${r.cls}, should be ${want.join(' or ')}`,
    new chess.Position(fen),
  );
};

// You lose nothing, but their queen or rook was there to take
expectGrade("doesn't call it a miss", 'rnb1kbnr/pppp1ppp/8/4q3/8/5N2/PPPPBPPP/RNBQK2R w KQkq - 0 5', 'b1c3', ['miss']);
expectGrade("doesn't call it a miss", 'r5k1/5ppp/8/8/8/8/1B3PPP/R5K1 w - - 0 20', 'h2h3', [
  'miss',
  'blunder',
  'mistake',
]);
// You could have checkmated
expectGrade("doesn't call it a miss", '6k1/5ppp/8/8/8/8/5PPP/3RQ1K1 w - - 0 20', 'h2h3', ['miss']);
// You put a piece where it can be taken
expectGrade("doesn't call it a blunder", 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd1h5', [
  'good',
  'inaccuracy',
  'excellent',
]);
expectGrade("doesn't call it a blunder", 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd1g4', [
  'inaccuracy',
  'mistake',
  'good',
]);
expectGrade("doesn't call it a blunder", 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', 'd1g4', [
  'blunder',
]);

// A slower checkmate still wins, but the one on the board is the thing to see
for (const [fen, uci] of [['6k1/5ppp/8/8/8/8/5PPP/3RQ1K1 w - - 0 20', 'h2h3']]) {
  const r = judge(fen, uci);
  const stop = blunderWarning(r, badStory({ fen0: fen, moves: [] }, r), goodStory({ fen0: fen, moves: [] }, r));
  check(stop && /checkmate/.test(stop.title), 'lets a checkmate in one go by', stop ? stop.title : 'says nothing');
}

// A game that ends with a capture: there is nothing after it to act out, but the last move still gets its message
{
  const scholarsMate = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'];
  const start = scholarsMate.slice(0, -1);
  const before = ask('search', start, { timeMs: 200 });
  const r = buildRecord(chess.START, start, 'h5f7', before, { score: -chess.MATE, pv: [] }, { moveNo: 4 });
  const game = { fen0: chess.START, moves: scholarsMate, recs: { 6: r }, opp: {}, level: 1, userColor: 0 };
  let words;
  try {
    words = JSON.stringify(feedbackMessage(game, r).tabs);
  } catch (error) {
    words = `crashed: ${error}`;
  }
  check(/checkmate/i.test(words), 'cannot look back at the winning capture', words);
}

// Whatever comes up in a game: a miss never cost you a piece
let moves = [];
for (let turn = 0; turn < 24; turn++) {
  const P = positionAt(chess.START, moves);
  if (P.status().over) break;
  const uci = P.uci(oneOf(P.legal()));
  const before = ask('search', moves, { timeMs: 120 });
  const after = chess.job({ kind: 'line', fen: chess.START, moves: moves.concat(uci), opts: { timeMs: 120 } });
  const r = buildRecord(chess.START, moves, uci, before, after, { moveNo: P.full });
  if (r.cls === 'miss') check(r.matRef > -1, 'calls it a miss, but it lost something', r.san, P);
  const all = ask('root', moves, { depth: 2, timeMs: 100 });
  moves = moves.concat(oneOf(all.slice(0, 4)).move);
}

// Taking on the right square with the wrong piece: "take their pawn on f7" is what you just did
{
  const line = 'e2e4 d7d6 d2d4 g8f6 b1c3 h7h5 f1c4 a7a6 g1f3 a8a7 f3g5 d6d5 c3d5 c8f5 d5f6 e7f6'.split(' ');
  const before = ask('search', line, { timeMs: 400 });
  const after = chess.job({ kind: 'line', fen: chess.START, moves: line.concat('c4f7'), opts: { timeMs: 400 } });
  const { bestIdea } = buildRecord(chess.START, line, 'c4f7', before, after, { moveNo: 9 });
  check(bestIdea === 'take with your knight instead', 'suggests the capture you just made', bestIdea);
}

// The opponents get stronger one by one, and none of them claims a rating nobody has measured
LEVELS.forEach((L, i) => {
  const words = [L.name, L.strength, L.blurb, L.tempo].join(' ');
  check(!('elo' in L) && !/\d{3}|rating|elo\b/i.test(words), 'an opponent with a made-up rating', words);
  if (i) {
    const weaker = LEVELS[i - 1];
    check((L.careless || 0) <= (weaker.careless || 0), 'a stronger opponent is more careless', L.name);
  }
});

// Words that have confused people
const page = read('src/page.html');
const written = filesNeededBy('src/app/main.js')
  .filter(path => !path.endsWith('pieces.js'))
  .map(path => read(path).replace(/(^|\s)\/\/ .*$/gm, ''))
  .join('\n');
check(!/>\s*Draw\s*</.test(page), 'a "Draw" button looks like offering a draw', 'page.html');
for (const words of [/big mistakes?/i, /forced mate/i, /\bcentipawn/i, /win material/i]) {
  check(!words.test(written), 'a phrase that was replaced is back', String(words));
}
finish();
