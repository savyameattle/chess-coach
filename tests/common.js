// Loaded before every test: the engine, the files that write the coach's words, and a few helpers.
// A test runs either in the browser (tests/index.html) or on its own (tests/run.sh). Both provide read() and print().

// Everything the tests need. The files these import are loaded too.
const SOURCES = [
  'src/coach/turn_message.js',
  'src/coach/move_messages.js',
  'src/coach/blunders.js',
  'src/coach/understand.js',
  'src/coach/lessons.js',
  'src/app/thinking_time.js',
];

const IMPORT = /^(?:import|export) (?:\{[^}]*\}|\* as \w+) from '([^']+)';\n/gm;

// A file and everything it imports, with each file after the ones it needs
function filesNeededBy(path, found = []) {
  const folder = path.split('/').slice(0, -1);
  for (const [, target] of read(path).matchAll(IMPORT)) {
    const parts = target.startsWith('../') ? [...folder.slice(0, -1), target.slice(3)] : [...folder, target.slice(2)];
    const needed = parts.join('/');
    if (!found.includes(needed)) filesNeededBy(needed, found);
  }
  if (!found.includes(path)) found.push(path);
  return found;
}

// As in src/build.py, the files are joined into one. The tests have to reach every top-level name, so const and let become var.
const join = files =>
  files
    .map(path => read(path))
    .join('\n')
    .replace(IMPORT, '')
    .replace(/^export /gm, '');
const asGlobals = code => code.replace(/^(const|let) /gm, 'var ');

const engineFiles = filesNeededBy('src/engine/index.js');
const appFiles = SOURCES.reduce((found, path) => filesNeededBy(path, found), []).filter(f => !engineFiles.includes(f));
const engineNames = [...read('src/engine/index.js').matchAll(/^export \{([^}]*)\}/gm)]
  .flatMap(match => match[1].split(','))
  .filter(name => name.trim());
(0, eval)(`var chess = (() => { 'use strict'; ${join(engineFiles)}; return { job, ${engineNames} }; })();`);
(0, eval)(asGlobals(join(appFiles)));

// The same "random" numbers every time, so a failure can be repeated. Pass another SEED to play different games.
var SEED = typeof SEED === 'undefined' ? 71 : SEED;
let randomState = SEED;
Math.random = () => {
  randomState = (randomState * 1103515245 + 12345) & 0x7fffffff;
  return randomState / 0x7fffffff;
};

// The engine stops thinking when its time is up. Here time only passes when it looks at the clock, which it does after every 2048 positions.
// So it finds the same moves on a slow computer as on a fast one.
let clockTime = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => (clockTime += 6) } });

const noTags = html =>
  String(html || '')
    .replace(/<\/p>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim();
const oneOf = list => list[Math.floor(Math.random() * list.length)];
const ask = (kind, moves, opts) => chess.job({ kind, fen: chess.START, moves, opts });

const results = { checked: 0, failed: 0 };
function fail(what, detail, position) {
  results.failed++;
  print(`FAIL ${what}: ${detail}` + (position ? `\n     ${position.fen()}` : ''));
}

function check(ok, what, detail, position) {
  results.checked++;
  if (!ok) fail(what, detail, position);
}

function finish(extra) {
  print(
    (results.failed ? 'FAILED' : 'PASSED') +
      `: ${results.checked} checks, ${results.failed} failed` +
      (extra ? `. ${extra}` : ''),
  );
}

// Every "your knight on f3" in a sentence must really be there, in at least one of the positions given.
function checkPiecesNamed(text, you, positions) {
  const naming = /\b(your|their) (pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/gi;
  // "Their knight took your pawn on c7": the pawn is gone, and that's the point
  for (const [words, whose, piece, square] of text.replace(/ took your \w+ on [a-h][1-8]/g, '').matchAll(naming)) {
    const real = positions.some(p => {
      const man = p.board[chess.parseSquare(square)];
      return (
        man &&
        (chess.sideOf(man) === you) === (whose.toLowerCase() === 'your') &&
        chess.PIECE_NAMES[chess.typeOf(man)] === piece.toLowerCase()
      );
    });
    check(real, 'names a piece that is not there', `"${words}" in: ${text}`, positions[0]);
  }
}

const checkWords = (text, position) => check(!/undefined|null|NaN|\?\?/.test(text), 'broken text', text, position);

// Every move in a story must be legal, in order.
function checkStory(story, title) {
  const board = story.base.clone();
  for (const step of story.steps) {
    const move = board.fromUci(step.uci);
    check(move, 'illegal move in a story', `${step.uci} in: ${title}`, board);
    if (!move) return;
    board.make(move);
  }
}

// ---------- Questions to the coach (questions.js and any_position.js) ----------
let asked = 0;

function coachAt(fen, moves, level, before) {
  const A = chess.job({ kind: 'advise', fen, moves, opts: { timeMs: 500 } });
  const P = positionAt(fen, moves);
  const C = { fen0: fen, moves, pos: P, side: P.turn, analysis: A, level: level || 3, name: 'Marlow', theirMove: null };
  if (before) {
    C.theirMove = {
      s: before.score,
      m: before.move,
      pv: before.pv,
      a: A.score,
      am: A.move,
      apv: A.pv,
      t: A.threat && A.threat.pv,
      ts: A.threat && A.threat.score,
    };
  }
  C.M = addQuestions(turnMessage(fen, moves, P.turn, A, 'ways'), C);
  C.best = C.M.tabs.filter(t => t.ask).sort((a, b) => b.weight - a.weight);
  return C;
}

// what app code does when you tap a question
function answerTo(C, q, ms) {
  const lines = (q.need || []).map(need => {
    let fen = C.fen0;
    let moves = C.moves.slice(0, C.moves.length - (need.before || 0));
    if (need.pass) {
      const Q = positionAt(fen, moves);
      Q.makeNull();
      fen = Q.fen();
      moves = [];
    }
    return chess.job({ kind: 'line', fen, moves: moves.concat(need.after), opts: { timeMs: ms || 300 } });
  });
  const answer = q.make(lines);
  answer.words = answer.walk ? answer.walk.map(s => noTags(s.html)).join(' ') : noTags(answer.html);
  return answer;
}

// every position an answer could be talking about
function positionsOf(C, answer) {
  const out = [C.pos];
  if (C.moves.length) out.push(positionAt(C.fen0, C.moves.slice(0, -1)));
  for (const x of [answer].concat(answer.walk || [])) {
    if (x.base) out.push(x.base);
    if (!x.story) continue;
    const Q = x.story.base.clone();
    for (const s of x.story.steps) {
      const m = Q.fromUci(s.uci);
      check(m, 'a story with a move that is not allowed', s.uci, Q);
      if (!m) break;
      Q.make(m);
      out.push(Q.clone());
    }
  }
  return out;
}

function checkAnswer(C, q, depth) {
  const answer = answerTo(C, q);
  asked++;
  checkWords(`${q.title} ${answer.words}`, C.pos);
  check(answer.words.length > 12, 'an empty answer', q.title, C.pos);
  // follow the moves the answer mentions, so a piece that has moved by then still counts
  const places = positionsOf(C, answer);
  const line = C.analysis.pv || [];
  for (let i = 1; i <= Math.min(4, line.length); i++) places.push(positionAfter(C.pos, line.slice(0, i)));
  checkPiecesNamed(answer.words, C.side, places.filter(Boolean));
  if (depth < 1) for (const next of answer.more || []) if (next) checkAnswer(C, next, depth + 1);
  return answer;
}
