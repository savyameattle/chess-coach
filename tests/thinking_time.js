// Opponent's thinking time: in simulated games, nobody may run out of time, and moves should not all take equally long.
const GAMES_EACH = 300;
for (const [minutes, inc] of [
  [1, 0],
  [3, 2],
  [5, 0],
  [10, 0],
  [30, 0],
]) {
  for (const L of LEVELS) {
    const times = [];
    let ranOut = 0;
    for (let g = 0; g < GAMES_EACH; g++) {
      let left = minutes * 60000;
      for (let n = 0; n < 60 && left > 0; n++) {
        const t = thinkingTime({
          level: L,
          left,
          inc: inc * 1000,
          movesPlayed: n,
          choices: 30,
          isKnown: n < 4,
          isTakingBack: Math.random() < 0.15,
          isInCheck: Math.random() < 0.05,
          lead: Math.random() * 300,
        });
        times.push(t);
        left += inc * 1000 - t;
      }
      if (left <= 0) ranOut++;
    }
    times.sort((a, b) => a - b);
    const quick = times[Math.floor(times.length * 0.1)];
    const slow = times[Math.floor(times.length * 0.9)];
    const where = `${L.name}, ${minutes} min + ${inc}`;
    check(!ranOut, 'ran out of time', `${where}: ${ranOut} of ${GAMES_EACH} games`);
    check(slow > quick * 2, 'moves all take the same time', `${where}: ${Math.round(quick)} to ${Math.round(slow)} ms`);
  }
}

// With no clock there is nothing to wait for
for (const L of LEVELS) {
  check(
    thinkingTime({ level: L, left: null, movesPlayed: 12, choices: 30 }) === 0,
    'pretends to think without a clock',
    L.name,
  );
}

// Short of time: faster, and a little worse, but only then
const typical = (L, left) => {
  let sum = 0;
  for (let i = 0; i < 400; i++) sum += thinkingTime({ level: L, left, inc: 0, movesPlayed: 25, choices: 30, lead: 60 });
  return sum / 400;
};
for (const L of LEVELS) {
  const calmly = typical(L, 300000);
  const rushing = typical(L, 10000);
  check(
    rushing < 800 && rushing < calmly / 5,
    'does not hurry with 10 seconds left',
    `${L.name}: ${Math.round(rushing)} ms`,
  );
  check(inHurry(L, hurryOf(300000, 0)) === L, 'plays worse with plenty of time', L.name);
  const low = inHurry(L, hurryOf(10000, 0));
  check(low.careless > (L.careless || 0) || low.snap > 0, 'plays just as well with 10 seconds left', L.name);
}
check(hurryOf(10000, 5000) < hurryOf(10000, 0), 'ignores the time added each move', '');

finish();
