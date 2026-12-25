// The coach must not contradict itself: play what it suggests, and check that it doesn't call that a mistake or stop it.
const POSITIONS = 8;
let followed = 0;
let tested = 0;
let game = [];

function suggestedMoves(message, position) {
  const found = new Set();
  const legal = position.legal().map(m => position.uci(m));
  for (const tab of message.tabs) {
    if (tab.hint) {
      found.add(legal.find(uci => uci.startsWith(chess.squareName(tab.hint.from) + chess.squareName(tab.hint.to))));
    }
    // an arrow in your colour looks like a suggestion, so it has to be one
    for (const line of tab.lines || []) {
      if (line.who === 'you' && tab.key !== 'next') {
        const uci = legal.find(u => u.startsWith(chess.squareName(line.from) + chess.squareName(line.to)));
        check(uci, 'an arrow for a move that is not allowed', message.title, position);
        found.add(uci);
      }
    }
    if (tab.story && tab.story.kind === 'good' && tab.story.steps[0]) found.add(tab.story.steps[0].uci);
    for (const way of tab.ways || []) for (const move of way.moves) found.add(move.uci);
  }
  return [...found].filter(Boolean);
}

// Two positions from real games where the coach let its player down.
function fromGame(fen, opts) {
  const position = new chess.Position(fen);
  const advice = chess.job({ kind: 'advise', fen, moves: [], opts });
  return { position, advice, message: turnMessage(fen, [], position.turn, advice, 'ways') };
}
{
  // it used to suggest e4 here, and then call e4 a blunder
  const fen = 'r1b2k1r/p1pqbpp1/1pn1pn2/3p3p/Q1PP4/P1NBPN2/1P1B1PPP/R4RK1 w - - 0 15';
  const { position, message } = fromGame(fen, {});
  check(suggestedMoves(message, position)[0] === 'c4d5', 'suggests the wrong move', message.title, position);
}
{
  // rook takes c7 is best, but the rook can be taken: the coach has to say what happens then
  const fen = 'r4k1r/2pq1pp1/3b1n2/BN1p3p/Q2P4/P2BP3/1P3PPP/2R2RK1 w - - 0 20';
  const { position, advice, message } = fromGame(fen, {});
  check(advice.move === 'c1c7', 'misses the best move', advice.move, position);
  const text = noTags(message.tabs[0].html);
  check(/can take your rook, but/.test(text), 'does not mention the risk', text, position);
}

while (tested < POSITIONS) {
  // a few careless moves for both sides, then ask the coach
  for (let i = 0; i < 7; i++) {
    const all = ask('root', game, { depth: 2, timeMs: 150 });
    if (!all.length) break;
    game = game.concat(all[Math.floor(Math.random() * Math.min(4, all.length))].move);
  }
  const position = positionAt(chess.START, game);
  if (position.status().over || game.length > 80) {
    game = [];
    continue;
  }
  tested++;
  const advice = ask('advise', game, { timeMs: 350, closeMs: 250, threatMs: 150 });
  const message = turnMessage(chess.START, game, position.turn, advice, false);
  const suggested = suggestedMoves(message, position);
  check(suggested.length, 'no move to show', message.title, position);

  check(
    message.tone === 'danger' || suggested[0] === advice.move,
    'the first suggestion is not the best move',
    `${suggested[0]}, best ${advice.move}`,
    position,
  );

  // another move can be equally good, but only one is "the best move"
  const other = oneOf(
    position
      .legal()
      .map(m => position.uci(m))
      .filter(uci => uci !== advice.move),
  );
  if (other) {
    const after = ask('search', game.concat(other), { timeMs: 200 });
    const record = buildRecord(chess.START, game, other, advice, after, { moveNo: position.full });
    check(
      verdict(record) !== 'the best move' || (!after.move && after.score < -90000),
      'two best moves',
      `${other} and ${advice.move}`,
      position,
    );
  }

  for (const uci of suggested.slice(0, 5)) {
    const after = ask('search', game.concat(uci), { timeMs: 250 });
    const record = buildRecord(chess.START, game, uci, advice, after, { moveNo: position.full });
    followed++;
    check(!SLIPS.includes(record.cls), 'criticises its own suggestion', `${uci} is called: ${record.cls}`, position);
    check(
      winChance(advice.score) - winChance(-after.score) < 20,
      'suggests a bad move',
      `${uci}, best ${advice.move}`,
      position,
    );
  }
}
finish(`Suggestions followed: ${followed}`);
