// The questions players really asked, and the words they use for them. The coach has to see them coming and answer them right.
const says = (what, text, ...parts) => {
  for (const part of parts) check(part.test(text), what, `missing ${part} in: ${text}`);
};

// Three questions a real player had, and what the coach should have said
const ROOK = 'r4k1r/2pq1pp1/3b1n2/BN1p3p/Q2P4/P2BP3/1P3PPP/2R2RK1 w - - 0 20';
{
  // "Can't the bishop just take my rook? And then I take back?"
  const C = coachAt(ROOK, []);
  const first = C.best[0];
  const answer = answerTo(C, first.ask, 600);
  check(/their bishop just take my rook/.test(first.title), 'does not see the obvious question', first.title, C.pos);
  says('does not explain the rook', answer.words, /guarding b4/, /bishop to b4, with check/, /Don't take back/);
  const back = answer.more.find(q => q.kind === 'back');
  check(back, 'no follow-up about taking back', answer.more.map(q => q.title).join(), C.pos);
  if (back) says('does not explain taking back', answerTo(C, back, 600).words, /^No/, /queen/);
}
{
  // "He had a free rook and just moved his queen away. Why?"
  const before = chess.job({ kind: 'search', fen: ROOK, moves: ['c1c7'], opts: { timeMs: 500 } });
  const C = coachAt(ROOK, ['c1c7', 'd7d8'], 3, before);
  const first = C.best[0];
  check(first.title === "Why didn't they take my rook on c7?", 'does not see the obvious question', first.title, C.pos);
  says('does not explain why they left the rook', answerTo(C, first.ask, 600).words, /cost them more/, /bishop to b4/);
  const mind = turnQuestions(C).find(q => q.key === 'mind');
  const walk = answerTo(C, mind, 600);
  check(walk.walk && walk.walk.length >= 4, 'no walk through their thinking', walk.words, C.pos);
  says(
    'the walk skips a step',
    walk.words,
    /was attacking their queen on d7/,
    /obvious move was to take your rook/,
    /played queen to d8/,
    /Your best answer/,
  );
}
{
  // "It's telling me to sacrifice my queen. Am I missing something?"
  const C = coachAt('3q2kr/5pp1/2R2n2/rN1p3p/1Q1P4/P2BP3/1P3PPK/5R2 w - - 0 27', []);
  says(
    'does not say it straight',
    `${C.M.title}. ${noTags(C.M.tabs[0].html)}`,
    /Take it with your queen|Take their .*Use your queen/,
    /then you checkmate them/,
  );
  const first = C.best[0];
  check(/their queen just take my queen/.test(first.title), 'does not see the obvious question', first.title, C.pos);
  says(
    'does not explain the checkmate',
    answerTo(C, first.ask, 600).words,
    /guarding c8/,
    /rook covers f8/,
    /bishop covers h7/,
  );
}

// Typed questions, in the words people use
{
  const C = coachAt(ROOK, []);
  // What you type, and what the answer has to say. The questions the coach already had ready keep their own key.
  const typed = [
    ["can't the bishop just take my rook?", 'risk'],
    ['what if bishop takes rook', 'risk'],
    ['but what if they take it', 'risk'],
    ["who's winning?", 'score'],
    ['can I just take back?', /^No\. You'd lose a queen/],
    ['what about Nxd6', /^No\. You'd lose a queen and only get a bishop/],
    ['why not take the bishop with my knight', /^No\. You'd lose a queen and only get a bishop/],
    ['knight to c3', /^No\. You'd lose a bishop/],
    ['whats a fork', /attacks two things at once/],
    ['how does a horse move?', /^A knight moves in an L/],
    ['is my knight safe', /^Yes\. Your knight on b5/],
    ['what should I do', /^Play rook takes pawn on c7/],
    ['why?', /You win a pawn/],
    ['should I castle', /^You can't castle any more/],
  ];
  for (const [text, want] of typed) {
    const question = understand(text, C, C.M);
    if (!question || !question.make) {
      check(false, 'misunderstands a question', text);
    } else if (typeof want === 'string') {
      check(question.key === want, 'misunderstands a question', `"${text}" as ${question.key}`);
    } else {
      const { words } = answerTo(C, question, 600);
      check(want.test(words), 'gives the wrong answer', `"${text}": ${words}`);
    }
    if (question && question.make) checkAnswer(C, question, 1);
  }
  check(!understand('purple monkey', C, C.M), 'makes something of nonsense', 'purple monkey');
}

finish(`Questions answered: ${asked}`);
