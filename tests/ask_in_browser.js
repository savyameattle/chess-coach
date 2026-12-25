// Plays through the real page like play_in_browser.js, and taps every question the coach offers on the way.
// Paste into the browser console:
//   eval(await (await fetch('tests/play_in_browser.js')).text()); eval(await (await fetch('tests/ask_in_browser.js')).text());
//   await asker.play(20)
// asker.answers has every question with its answer, asker.problems anything that looks wrong, asker.waits how long the opponent took.
window.asker = (() => {
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const coach = () => document.querySelector('#coach');
  const answers = [];
  const problems = [];
  const waits = [];
  const text = part => ((coach().querySelector(part) || {}).textContent || '').trim();
  const sub = () => (document.querySelector('#rMe .sub') || {}).textContent;

  function look(where) {
    const c = coach();
    const box = c.querySelector('.low');
    const ask = c.querySelector('.askb');
    if (/undefined|null|NaN/.test(c.textContent)) problems.push(`${where}: broken words`);
    if (ask && ask.getBoundingClientRect().bottom > c.getBoundingClientRect().bottom + 2) {
      problems.push(`${where}: the question box is out of sight`);
    }
    if (box && box.scrollWidth > box.clientWidth + 2 && innerWidth > 780) {
      problems.push(`${where}: a button is too wide`);
    }
    if (c.scrollWidth > c.clientWidth + 2) problems.push(`${where}: wider than the panel`);
  }

  async function askAll() {
    const seen = new Set();
    for (let i = 0; i < 4; i++) {
      const b = [...coach().querySelectorAll('.acts [data-k]')].find(x => !seen.has(x.textContent));
      if (!b) return;
      seen.add(b.textContent);
      const start = performance.now();
      b.click();
      while (/Looking at it/.test(text('.ans')) && performance.now() - start < 6000) await wait(50);
      const took = Math.round(performance.now() - start);
      if (took > 2500) problems.push(`${b.textContent}: took ${took} ms`);
      for (let k = 0; k < 8 && coach().querySelector('[data-on]'); k++) {
        coach().querySelector('[data-on]').click();
        await wait(60);
      }
      look(text('.q') || text('h2'));
      answers.push([text('h2'), text('.q'), text('.ans').replace(/\s+/g, ' ')].join(' ~ '));
    }
  }

  async function play(turns) {
    for (let i = 0; i < turns; i++) {
      const start = performance.now();
      while (sub() !== 'your move' && performance.now() - start < 15000) await wait(20);
      while (!coach().querySelector('.acts') && performance.now() - start < 15000) await wait(50);
      if (coach().querySelector('.acts [data-k]')) await askAll();
      const before = performance.now();
      const went = await window.robot.play(1);
      if (/ended/.test(went)) return went;
      let stopped = false;
      while (sub() !== 'your move' && performance.now() - before < 20000) {
        const go = [...coach().querySelectorAll('.acts button')].find(b => b.textContent === 'Carry on');
        if (go) {
          stopped = true;
          await askAll();
          const now = [...coach().querySelectorAll('.acts button')].find(b => b.textContent === 'Carry on');
          if (now) now.click();
        }
        if (/New game/.test(coach().textContent)) break;
        await wait(20);
      }
      if (!stopped) waits.push(Math.round(performance.now() - before));
    }
    return `played ${turns} turns`;
  }
  return { play, answers, problems, waits };
})();
