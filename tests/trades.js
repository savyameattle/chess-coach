// Trades: a fair trade is a normal move, so the coach must never call it a loss.
// Each case: a position, your move, what happens next, what you really lose, and what the coach must say.
const CASES = [
  [
    'a queen trade that leaves a bishop behind',
    '1rb2rk1/2ppbppp/p7/3Pq3/R7/1BPQ4/1P3PPP/2B2RK1 w - - 1 17',
    ['d3e3', 'e5e3', 'c1e3', 'b8b3', 'h2h3', 'h7h6'],
    'You lose a bishop after trading queens.',
    "Hold on. After the trade, you're down a bishop.",
  ],
  [
    'a knight trade that leaves pawns behind',
    'r1b1k2r/pp2bppp/2n1pn2/3p4/3P1B2/1qP2N2/PP1N1PPP/R3KB1R w KQkq - 0 10',
    ['f3e5', 'b3b2', 'a1b1', 'b2c3', 'e5c6', 'b7c6'],
    'You lose two pawns after trading knights.',
    "Hold on. After the trade, you're down two pawns.",
  ],
  ['queens for queens', '3qk3/8/8/8/8/8/3Q4/3RK3 w - - 0 1', ['d2d3', 'd8d3', 'd1d3'], '', null],
  ['a knight for a bishop', '4k3/8/6b1/8/8/3P4/8/1N2K3 w - - 0 1', ['b1d2', 'e8e7', 'd2e4', 'g6e4', 'd3e4'], '', null],
];

// A line that stops right after they capture is not a loss if you can simply take back.
{
  const position = new chess.Position('r2qr1k1/ppp1ppbp/1n1pbnp1/8/2PPPB2/1QNB1N2/PP3PPP/R4RK1 w - - 9 10');
  const you = position.turn;
  const line = ['c3a4', 'b6a4', 'b3a4', 'e6g4', 'd4d5', 'g4f3', 'g2f3', 'e7e5'];
  check(
    lineCost(position, line, you, 7) === 0,
    'even trades',
    `counted as ${lineCost(position, line, you, 7)}`,
    position,
  );
  check(lineCost(position, line.slice(0, 2), you, 7) === 0, 'a take-back after the line ends', 'not counted', position);
  position.make(position.fromUci(line[0]));
  const loss = lossStory(position, line.slice(1), you);
  check(!loss, 'even knight trade', 'called a loss: ' + (loss && loss.result), position);
}

for (const [name, fen, moves, result, title] of CASES) {
  const position = new chess.Position(fen);
  const you = position.turn;
  position.make(position.fromUci(moves[0]));
  const told = story(position, moves.slice(1), { you, want: 'lose', max: 6 });
  check(told.result === result, name, `says "${told.result}", should say "${result}"`, position);
  const stop = blunderWarning({ cls: 'blunder', loss: 30, flags: ['deep'] }, told, null);
  check(
    (stop && stop.title) === title,
    name,
    'the coach says "' + (stop && stop.title) + `", should say "${title}"`,
    position,
  );
}
finish();
