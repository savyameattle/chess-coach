// Questions typed in many different wordings, in positions where the coach once gave a wrong or silly answer.
const typed = (C, text) => {
  const question = understand(text, C, C.M);
  if (question?.make) return checkAnswer(C, question, 1).words;
  return question?.opens ? `go ${question.opens}` : '';
};
const reach = (fen, moves) =>
  coachAt(
    fen,
    moves,
    3,
    moves.length ? chess.job({ kind: 'search', fen, moves: moves.slice(0, -1), opts: { timeMs: 200 } }) : null,
  );

function expect(C, texts, good, bad) {
  for (const text of texts) {
    const words = typed(C, text);
    if (good) check(good.test(words), `wrong answer to "${text}"`, words || 'not understood', C.pos);
    if (bad) check(!bad.test(words), `should not say this to "${text}"`, words, C.pos);
  }
}

const WHY_THAT = [
  'why did they do that',
  'what were they thinking',
  'what was the point of their move',
  'why did marlow play that',
];
const PLAN = ['what do they want', 'what are they up to', 'are they threatening anything'];
const WHAT_TO_TAKE = ['can i win anything', 'what can i take', 'is anything free'];

{
  // You attack their bishop, and they leave it there. It was a mistake, not a clever plan.
  const C = reach('rnbqk1nr/pppp1ppp/8/4p3/1b2P3/P7/1PPP1PPP/RNBQKBNR b KQkq - 0 3', ['a7a6']);
  expect(
    C,
    [
      'why did they leave the bishop',
      'why did he leave his bishop to be taken',
      "why didn't they move their bishop",
      'is their bishop free',
    ],
    /mistake|free|missed|instead of saving/i,
    /wasn't losing anything|isn't a mistake/i,
  );
  expect(C, WHAT_TO_TAKE, /bishop on b4/);
}
{
  // A pawn comes forward and attacks a bishop. The coach once said that it "doesn't attack or protect anything".
  const C = reach('rn2k2r/pppp1ppp/4pn2/q5N1/2BP4/b1N5/PPPQ1PPP/R1B1K2R b KQkq - 0 8', ['b7b5']);
  expect(C, WHY_THAT, /attacks your bishop on c4/, /doesn't attack/);
  expect(C, ['can i save it', 'how do i save my bishop'], /./);
}
{
  // Their pawn is about to become a queen, and checkmate follows. "No threat" would be a lie, and so would "this stops it".
  const C = reach('k5r1/6bp/p3p2p/Pp2Pp1P/4P3/8/3p2P1/7K w - - 0 36', ['g2g3', 'f5e4']);
  expect(C, WHY_THAT, /checkmate/, /no threat|stops the checkmate/);
  expect(C, PLAN, /queen|checkmate/, /take your pawn|aren't threatening/);
}
{
  // Nothing has happened yet
  const C = reach(chess.START, []);
  expect(C, WHY_THAT, /haven't made a move/);
  expect(C, ['what should i do', 'whats the best move'], /Play/, /You win/);
}
{
  // The prize is a queen, not the first swap on the way there
  const C = reach('2k5/Brpr4/4n1p1/2RQ3p/P5PP/1p6/3K1P1R/8 b - - 6 37', []);
  check(!/rook for a knight/.test(C.M.title), 'the headline sells the move short', C.M.title, C.pos);
  // seven pawns to none: numbers above four have to be words too
  const D = reach('4k3/pppppppp/8/8/8/8/8/R3K2R w KQ - 0 1', []);
  expect(D, ["who's winning", 'am i ahead'], /eight pawns/);
}
{
  // Mate in one, and a longer one that isn't "That's checkmate" yet
  const one = reach('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', []);
  expect(one, ['what should i do', 'whats the best move'], /That's checkmate/);
  const more = reach('7k/8/8/8/8/8/R7/1R4K1 w - - 0 1', []);
  expect(more, ['what should i do'], /checkmate in \d/, /Play [^.]*\. That's checkmate/);
}
{
  // A pawn that looks free and isn't
  const C = reach('r1b1k1r1/1p1q1pp1/p1nbpB1p/3p4/3P4/2PQPN1P/PP3PP1/RN2K2R w KQq - 0 12', ['d3h7']);
  expect(C, WHAT_TO_TAKE, null, /^You can win their bishop on f6/);
}
finish(`Questions answered: ${asked}`);
