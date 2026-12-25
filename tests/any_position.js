// Random games: whatever comes up, the coach has questions ready and every answer is true to the board.
// Three of these run side by side, each with its own games.
const LOTS = 3;
let game = [];
let seen = 0;
while (seen < LOTS) {
  for (let i = 0; i < 6; i++) {
    const all = ask('root', game, { depth: 2, timeMs: 100 }).slice(0, 5);
    if (!all.length) break;
    game = game.concat(oneOf(all).move);
  }
  const P = positionAt(chess.START, game);
  if (P.status().over || game.length > 70) {
    game = [];
    continue;
  }
  seen++;
  const before = ask('search', game.slice(0, -1), { timeMs: 150 });
  const C = coachAt(chess.START, game, 1 + (seen % 6), before);
  check(C.best.length >= 2, 'nothing to ask', C.M.title, P);
  check(
    new Set(C.best.map(t => t.title)).size === C.best.length,
    'asks the same thing twice',
    C.best.map(t => t.title).join(' | '),
    P,
  );
  // looking back at their last move, and at one of yours
  const old = {
    fen0: chess.START,
    moves: game,
    level: C.level,
    userColor: C.side,
    opp: { [game.length - 1]: C.theirMove },
  };
  const M = { pos: P, tabs: [] };
  addLookBackQuestions(M, old, game.length - 1);
  const mine = oneOf(P.legal().map(m => P.uci(m)));
  const reply = chess.job({ kind: 'line', fen: chess.START, moves: game.concat(mine), opts: { timeMs: 200 } });
  const r = buildRecord(chess.START, game, mine, C.analysis, reply, { moveNo: P.full });
  const N = { pos: positionAfter(P, [mine]), tabs: [] };
  addLookBackQuestions(N, { ...old, moves: game.concat(mine) }, game.length, r);
  for (const tab of M.tabs) checkAnswer(C, tab.ask, 1);
  for (const tab of N.tabs) checkAnswer(C, tab.ask, 1);
  for (const tab of C.best.slice(0, 4)) {
    const answer = checkAnswer(C, tab.ask, 0);
    // "Can't I play this?" must agree with what the coach says once you play it
    if (/^not/.test(tab.key) && !P.inCheck()) {
      const uci = tab.key.slice(3);
      const after = chess.job({ kind: 'line', fen: chess.START, moves: game.concat(uci), opts: { timeMs: 300 } });
      const record = buildRecord(chess.START, game, uci, C.analysis, after, { moveNo: P.full });
      if (/^(That would be .*?\. )?Yes/.test(answer.words)) {
        check(!SLIPS.includes(record.cls), 'says yes to a move it then criticises', `${tab.title} ${record.cls}`, P);
      }
      if (/^(That would be .*?\. )?No\b/.test(answer.words)) {
        check(
          SLIPS.includes(record.cls) || record.cls === 'good',
          'says no to a good move',
          `${tab.title} ${record.cls}`,
          P,
        );
      }
    }
  }
}
finish(`Questions answered: ${asked}`);
