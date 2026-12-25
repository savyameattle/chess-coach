// What the opponent is up to: play a game against one opponent, and check every explanation of their moves against the board.
const HALF_MOVES = 24;
const opponent = LEVELS[2];
const kinds = {};
const adviceFor = moves => ask('advise', moves, { timeMs: 220, closeMs: 20, threatMs: 160 });

function yourMove(moves) {
  const advice = adviceFor(moves);
  const all = ask('root', moves, { depth: 2, timeMs: 200 });
  const luck = Math.random();
  if (luck < 0.5) return advice.move;
  if (luck < 0.85) return all[Math.min(all.length - 1, 1 + Math.floor(Math.random() * 5))].move;
  return oneOf(all).move;
}

function theirMove(moves) {
  const book = chess.bookMoves(moves);
  if (book.length && moves.length < (opponent.id <= 2 ? 4 : 14) && Math.random() < 0.92) {
    return { uci: oneOf(book), how: 'book' };
  }
  if (opponent.mode === 'best') {
    return { uci: ask('search', moves, { timeMs: 200, depth: opponent.depth }).move, how: 'search' };
  }
  const all = ask('root', moves, { depth: opponent.depth, timeMs: 500 });
  return Math.random() < opponent.careless
    ? { uci: oneOf(all).move, how: 'rand' }
    : { uci: all[Math.random() < 0.7 ? 0 : Math.min(2, all.length - 1)].move, how: 'pick' };
}

// Everything the explanation is based on. The names are described at the top of src/coach/their_move.js.
function whatTheEngineKnows(how, lastSearch, before, after, moves) {
  const known = { how };
  if (lastSearch) Object.assign(known, { s: lastSearch.score, m: lastSearch.move, pv: lastSearch.pv });
  if (after.status().over) return known;
  const advice = adviceFor(moves);
  const threat = advice.threat;
  Object.assign(known, {
    a: advice.score,
    am: advice.move,
    apv: advice.pv,
    t: threat ? threat.pv : null,
    ts: threat ? threat.score : null,
    k: null,
  });
  const bait = baitCheck(before, after, advice);
  if (bait) {
    const reply = ask('search', moves.concat(bait), { timeMs: 200 });
    if (-reply.score <= advice.score - 150) known.k = [bait].concat(reply.pv);
  }
  return known;
}

const you = SEED % 2;
const moves = [];
const position = new chess.Position(chess.START);
const game = { fen0: chess.START, moves, recs: {}, level: opponent.id };
const play = uci => {
  position.make(position.fromUci(uci));
  moves.push(uci);
};
let lastSearch = null;

while (moves.length < HALF_MOVES && !position.status().over) {
  try {
    if (position.turn === you) {
      play(yourMove(moves));
      lastSearch = position.status().over ? null : ask('search', moves, { timeMs: 220 });
      continue;
    }
    const before = position.clone();
    const choice = theirMove(moves);
    play(choice.uci);
    const known = whatTheEngineKnows(choice.how, lastSearch, before, position, moves);
    const meaning = readTheirMove(game, moves.length - 1, known);
    const message = mindMessage(game, moves.length - 1, known);
    kinds[meaning.kind] = (kinds[meaning.kind] || 0) + 1;

    const text = `${meaning.short} ${meaning.say.join(' ')}`;
    check(meaning.short && meaning.say.length, 'nothing to say', message.title, position);
    checkWords(text, position);
    checkPiecesNamed(text, you, [before, position]);
    for (const tab of message.tabs) {
      if (tab.story) {
        check(tab.story.steps.length, 'empty story', tab.key, position);
        checkStory(tab.story, message.title);
      }
      for (const line of tab.lines || []) {
        check(
          position.board[line.from] && position.board[line.to],
          'arrow to or from an empty square',
          message.title,
          position,
        );
      }
    }
  } catch (e) {
    fail('crash', `${e}\n${e.stack}`, position);
    break;
  }
}

finish(
  `${opponent.name}: ` +
    Object.entries(kinds)
      .map(([kind, n]) => `${kind} ${n}`)
      .join(', '),
);
