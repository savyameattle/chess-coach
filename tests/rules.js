// Chess rules: count every possible line of moves a few turns deep and compare with the known totals.
// One wrong rule (castling, en passant, promotion, pins) changes the count.
function countLines(position, depth) {
  if (!depth) return 1;
  let n = 0;
  for (const move of position.legal()) {
    position.make(move);
    n += countLines(position, depth - 1);
    position.unmake();
  }
  return n;
}

const KNOWN = [
  ['starting position', chess.START, 3, 8902],
  ['castling and pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ['castling', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];

for (const [name, fen, depth, want] of KNOWN) {
  const got = countLines(new chess.Position(fen), depth);
  check(got === want, name, `${got} lines, should be ${want}`);
}

// The files that draw the page aren't loaded here, but they must at least be readable
{
  const app = join(filesNeededBy('src/app/main.js').filter(path => !engineFiles.includes(path)));
  let problem = '';
  try {
    new Function(app);
  } catch (error) {
    problem = String(error);
  }
  check(!problem, 'the app does not load', problem);
}

finish();
