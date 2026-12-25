// The coach's words: play a game with a careless player, read everything the coach would say, and check it against the board.
const HALF_MOVES = 36;
let bestMove = null; // the engine's choice for the turn being checked
let blunders = 0;

function checkMessage(message, you, when) {
  for (const tab of message.tabs) {
    const board = tab.base || message.pos;
    const title = message.title;
    const isYours = square => chess.sideAt(board, square) === you;
    // In danger messages the piece under attack is yours. In chances it is theirs.
    const attackerIsYours = message.tone === 'chance';

    check(tab.html || tab.lead || tab.story || tab.ways || tab.plan, 'empty answer', `${tab.key} in: ${title}`, board);

    const headline = tab === message.tabs[0] && !/^Put your/.test(title) ? title : '';
    const text = [noTags(tab.html), noTags(tab.after), headline, (tab.ways || []).map(w => w.sub).join('. ')].join(' ');
    checkWords(text, board);
    if (when === 'your turn') checkPiecesNamed(text, you, [board]);

    for (const line of tab.lines || []) {
      if (board.board[line.from]) {
        check(isYours(line.from) === (line.who === 'you'), 'arrow in the wrong colour', title, board);
      } else {
        check(
          line.then,
          'arrow from an empty square',
          `${chess.squareName(line.from)} to ${chess.squareName(line.to)} in: ${title}`,
          board,
        );
      }
    }
    if (tab.ev) {
      for (const s of tab.ev.att) {
        check(
          board.board[s] && isYours(s) === attackerIsYours,
          'wrong attacker',
          `${chess.squareName(s)} in: ${title}`,
          board,
        );
      }
      for (const s of tab.ev.prot) {
        check(
          board.board[s] && isYours(s) !== attackerIsYours,
          'wrong protector',
          `${chess.squareName(s)} in: ${title}`,
          board,
        );
      }
    }
    for (const way of tab.ways || []) {
      check(way.moves.length, 'a suggestion without a move', way.title, board);
      for (const move of way.moves) {
        check(board.fromUci(move.uci), 'suggests an illegal move', `${move.uci} in: ${way.title}`, board);
      }
      if (way.best && way.moves.length) {
        check(
          way.moves[0].uci === bestMove,
          'the "best" suggestion is not the best move',
          `${way.moves[0].uci}, should be ${bestMove}`,
          board,
        );
      }
    }
    if (tab.story) checkStory(tab.story, title);
  }
}

// "They win it for nothing" must not be said when you could simply take back.
const originalStory = story;
story = (position, moves, options) => {
  const told = originalStory(position, moves, options);
  if (told.result && !(options && options.short) && /for nothing/.test(told.result)) {
    const last = told.steps[told.steps.length - 1];
    const back = takeBacks(
      position,
      told.steps.map(s => s.uci),
      last.to,
    );
    check(
      !back.length,
      'says "for nothing", but there is a take-back',
      `${back[0]} after ` + told.steps.map(s => s.text).join(', '),
      position,
    );
  }
  return told;
};

// A big threat must never be hidden behind an ordinary plan, and an attacked pawn must at least be mentioned.
function checkNothingMissed(message, position, advice, you) {
  if (message.tone !== 'plan') return;
  const threat = advice.threat ? advice.threat.score + chess.evaluate(position) : 0;
  if (threat >= 300 && !position.inCheck() && advice.score <= 90000) {
    const passed = position.clone();
    passed.makeNull();
    const loss = lossStory(passed, advice.threat.pv || [advice.threat.move], you);
    check(
      !(loss && (loss.mate || loss.net <= -2)),
      'a big threat was not mentioned',
      `${advice.threat.move} in: ${message.title}`,
      position,
    );
  }
  const text = noTags(message.tabs[0].html) + noTags(message.tabs[0].after);
  const pawns = dangers(position, you).filter(
    s => chess.typeAt(position, s) === chess.PAWN && realAttackers(position, s, you ^ 1).length,
  );
  if (pawns.length && !message.loose) {
    const said =
      /could take your|out of danger/.test(text) || pawns.some(s => text.includes(`pawn on ${chess.squareName(s)}`));
    check(said, 'an attacked pawn was not mentioned', `${message.title}: ${text}`, position);
  }
  const arrow = (message.tabs[0].lines || [])[0];
  if (/^Put a pawn in the centre/.test(message.title) && arrow) {
    check(!CENTRE.includes(arrow.from), 'that pawn is already in the centre', message.title, position);
  }
}

function carelessMove(advice, moves) {
  const all = ask('root', moves, { depth: 2, timeMs: 250 });
  const luck = Math.random();
  if (luck < 0.45) return advice.move;
  if (luck < 0.8) return all[Math.min(all.length - 1, 1 + Math.floor(Math.random() * 6))].move;
  return oneOf(all).move;
}

function opponentMove(moves) {
  const book = chess.bookMoves(moves);
  if (book.length && moves.length < 6) return oneOf(book);
  const all = ask('root', moves, { depth: 2, timeMs: 250 });
  return all[Math.random() < 0.7 ? 0 : Math.min(all.length - 1, Math.floor(Math.random() * 5))].move;
}

const you = SEED % 2;
const moves = [];
const position = new chess.Position(chess.START);
const game = { fen0: chess.START, moves, recs: {} };
const play = uci => {
  position.make(position.fromUci(uci));
  moves.push(uci);
};

while (moves.length < HALF_MOVES && !position.status().over) {
  try {
    if (position.turn !== you) {
      play(opponentMove(moves));
      checkMessage(theirMoveMessage(game, moves.length - 1, 'Marlow'), you, 'their move');
      continue;
    }
    // before your move
    const advice = ask('advise', moves, { timeMs: 250, closeMs: 200, threatMs: 180 });
    bestMove = advice.move;
    const message = turnMessage(chess.START, moves, you, advice, moves.length % 4 < 2);
    checkMessage(message, you, 'your turn');
    checkNothingMissed(message, position, advice, you);

    // after your move
    const before = moves.slice();
    play(carelessMove(advice, moves));
    const after = position.status().over
      ? { move: null, score: position.inCheck() ? -chess.MATE : 0, pv: [] }
      : ask('search', moves, { timeMs: 250 });
    const record = buildRecord(chess.START, before, moves[moves.length - 1], advice, after, {
      moveNo: position.full,
      repeat: false,
    });
    game.recs[record.ply] = record;
    checkMessage(feedbackMessage(game, record), you, 'feedback');

    const stop = blunderWarning(record, badStory(game, record), goodStory(game, record));
    if (stop) {
      blunders++;
      checkMessage(stopMessage(game, { ...stop, record, tries: 1 + (before.length % 2) }, false), you, 'stop');
    }
  } catch (e) {
    fail('crash', `${e}\n${e.stack}`, position);
    break;
  }
}

finish(`Blunders caught: ${blunders}`);
