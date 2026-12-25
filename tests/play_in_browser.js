// Plays a whole game through the real page: it clicks the board and the buttons the way a person would.
//
// How to use it: serve the folder, start a game, and turn off "Opponent uses the clock like a person" under Menu, Time limit.
// Then paste this into the browser console:
//   eval(await (await fetch('tests/play_in_browser.js')).text()); await robot.play(60)
// It returns how the game went. robot.log has what the coach said each turn, and robot.errors anything that broke.
window.robot = (() => {
  const $ = selector => document.querySelector(selector);
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const log = [];
  const errors = [];
  addEventListener('error', e => errors.push(e.message));
  addEventListener('unhandledrejection', e => errors.push(String(e.reason)));

  const headline = () => ($('#coach h2') || {}).textContent;
  const buttons = () => [...document.querySelectorAll('#coach .acts button')];
  const labels = () => buttons().map(b => b.textContent);
  const press = label => {
    const b = buttons().find(x => x.textContent === label);
    if (b) b.click();
  };

  // Squares are [column, row] as they appear on screen, from the top left.
  function tap([column, row]) {
    const box = $('#board').getBoundingClientRect();
    const size = box.width / 8;
    const at = {
      clientX: box.left + (column + 0.5) * size,
      clientY: box.top + (row + 0.5) * size,
      bubbles: true,
      pointerId: 1,
      isPrimary: true,
    };
    $('#board').dispatchEvent(new PointerEvent('pointerdown', at));
    $('#board').dispatchEvent(new PointerEvent('pointerup', at));
  }
  const marked = kind =>
    [...document.querySelectorAll(`#board .bd-hl .${kind}`)].map(e =>
      [parseFloat(e.style.left), parseFloat(e.style.top)].map(x => Math.round(x / 12.5)),
    );

  function note(moment) {
    const coach = $('#coach');
    const hidden = coach.scrollHeight - coach.clientHeight;
    const problems = [
      hidden > 10 ? `the coach needs scrolling: ${hidden}px` : '',
      document.documentElement.scrollWidth > innerWidth ? 'the page is too wide' : '',
    ].filter(Boolean);
    log.push([moment, headline(), labels().join(' | '), ...problems].join(' ~ '));
  }

  async function yourTurn() {
    for (let i = 0; i < 100; i++) {
      if (labels().includes('New game')) return false;
      if (labels().includes('Carry on')) {
        note('mistake');
        press('Carry on');
      }
      const status = $('#rMe .sub');
      if (
        status &&
        status.textContent === 'your move' &&
        labels().length &&
        !$('#coach').matches('.old') &&
        !/Looking at/.test($('#coach').textContent)
      ) {
        return true;
      }
      await wait(150);
    }
    return false;
  }

  // Finds a piece that can move, preferring captures about half the time.
  function choose() {
    const squares = [];
    for (let c = 0; c < 8; c++) for (let r = 0; r < 8; r++) squares.push([c, r]);
    squares.sort(() => Math.random() - 0.5);
    let choice = null;
    for (const from of squares) {
      tap(from);
      const captures = marked('cap');
      const targets = captures.length ? captures : marked('dot');
      const wanted = captures.length && Math.random() < 0.5;
      if (targets.length && (!choice || wanted)) choice = { from, to: targets[0] };
      if (marked('sel').length) tap(from); // let go of it again
      if (wanted) break;
    }
    return choice;
  }

  async function turn() {
    if (!(await yourTurn())) return false;
    note('turn');
    const choice = choose();
    if (!choice) return false;
    tap(choice.from);
    tap(choice.to);
    const promote = $('#board .bd-promo:not([hidden]) button');
    if (promote) promote.click();
    await wait(350);
    for (let i = 0; i < 25 && /Looking at it/.test($('#coach').textContent); i++) await wait(120);
    const anyway = labels().find(label => /anyway/i.test(label)); // the coach stopped a blunder
    if (anyway) {
      note('stopped');
      press(anyway);
      await wait(200);
    }
    return true;
  }

  async function play(turns) {
    for (let i = 0; i < turns; i++) {
      if (!(await turn())) {
        note('end');
        return `ended after ${i} turns: ${headline()}`;
      }
    }
    return `still going after ${turns} turns`;
  }
  return { play, log, errors };
})();
