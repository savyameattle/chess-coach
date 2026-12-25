// Draws arrows on the real page and checks that they come and go when they should.
//
// How to use it: serve the folder, open the page and start a new game as White, with no moves played yet.
// Then paste this into the browser console:
//   eval(await (await fetch('tests/draw_in_browser.js')).text()); await drawing.check()
// It plays a few moves in that game and returns anything that went wrong.
window.drawing = (() => {
  const $ = selector => document.querySelector(selector);
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const shapes = () => $('#board .bd-draw').children.length;
  const problems = [];
  let checks = 0;
  function expect(what, got, want) {
    checks++;
    if (got !== want) problems.push(`${what}: expected ${want}, got ${got}`);
  }

  // Squares are names like 'e4', with White at the bottom.
  function send(type, square, extra) {
    const box = $('#board').getBoundingClientRect();
    const size = box.width / 8;
    $('#board').dispatchEvent(
      new PointerEvent(type, {
        clientX: box.left + ('abcdefgh'.indexOf(square[0]) + 0.5) * size,
        clientY: box.top + (8 - square[1] + 0.5) * size,
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        ...extra,
      }),
    );
  }
  function drag(from, to, extra) {
    send('pointerdown', from, extra);
    send('pointermove', to, extra);
    send('pointerup', to, extra);
  }
  const right = { button: 2 };
  const tap = square => drag(square, square);
  const pieces = () => $('#board .bd-pcs').innerHTML;

  async function yourTurn() {
    for (let i = 0; i < 80; i++) {
      await wait(150);
      const carryOn = [...document.querySelectorAll('#coach .acts button')].find(b => b.textContent === 'Carry on');
      if (carryOn) carryOn.click();
      if (/your move/.test($('#rMe').textContent)) return;
    }
    problems.push('it was never your turn again');
  }

  async function check() {
    const start = pieces();
    drag('g1', 'f3', right);
    expect('the right button draws an arrow', shapes(), 1);
    drag('f1', 'c4', { ctrlKey: true });
    expect('Control and drag draws an arrow', shapes(), 2);
    drag('f7', 'f7', right);
    expect('a right click draws a circle', shapes(), 3);
    drag('f7', 'f7', right);
    expect('drawing it again rubs it out', shapes(), 2);
    drag('a2', 'a9', right);
    expect('letting go outside the board draws nothing', shapes(), 2);
    send('pointerdown', 'a2', right);
    send('pointerdown', 'b2', { pointerId: 2 });
    send('pointerup', 'b2', { pointerId: 2 });
    send('pointerup', 'a2', right);
    expect('a second finger cancels the drawing', shapes(), 2);
    expect('drawing never moves a piece', pieces(), start);

    tap('d2');
    expect('picking up your own piece keeps the plan', shapes(), 2);
    tap('d2');
    tap('e5');
    expect('clicking an empty square clears it', shapes(), 0);

    $('#tDraw').click();
    drag('e2', 'e4');
    expect('with Arrows on, the left button draws', shapes(), 1);
    expect('and does not move the piece', pieces(), start);
    $('#tDraw').click();
    drag('g1', 'f3', right);
    drag('f1', 'c4', right);
    drag('e2', 'e4');
    await wait(100);
    expect('playing a move you drew removes only that arrow', shapes(), 2);
    await yourTurn();
    expect("the plan is still there after the opponent's move", shapes(), 2);

    $('#tMoves').click();
    $('#mPrev').click();
    expect('looking back at an earlier move clears it', shapes(), 0);
    drag('d2', 'd4', right);
    expect('you can draw on an earlier position', shapes(), 1);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect('Escape clears it', shapes(), 0);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    drag('g1', 'f3', right);
    drag('a2', 'a3');
    await wait(100);
    expect('playing something else ends the plan', shapes(), 0);
    await yourTurn();
    return problems.length ? problems : `PASSED: ${checks} checks, 0 failed`;
  }
  return { check, drag, right, shapes, problems };
})();
