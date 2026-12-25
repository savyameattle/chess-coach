// The result of a story ("You lose a knight for nothing."), said in other ways.

/** Inside a sentence, for something that will go wrong: "If you let that happen, you lose a knight for nothing." */
export const yourLoss = result =>
  result
    .replace(/^That's checkmate. You lose\.$/, 'it ends in checkmate.')
    .replace(/^(You|They) /, word => word.toLowerCase());

/** Inside a sentence, for something you can do: "you can win a knight." */
export const yourWin = result =>
  result
    .replace(/^You (win back|win|get) /, 'you can $1 ')
    .replace(/^That's checkmate. You win\.$/, 'you can force checkmate.')
    .replace(/^Both of you/, 'both of you');

/** For a move that could still be played: "You'd lose a knight." */
export const wouldBe = result =>
  result
    .replace(/^You (lose|win|get) /, "You'd $1 ")
    .replace(/^They get /, "They'd get ")
    .replace(/, and you (lose|only get) /, ", and you'd $1 ");

/** For a move they didn't play: "You would have lost a knight." */
export const wasWould = result =>
  result
    .replace(/^You lose /, 'You would have lost ')
    .replace(/^They get /, 'They would have got ')
    .replace(/^That's checkmate. You lose\.$/, 'That was checkmate.')
    .replace(', and you lose ', ', and you would have lost ')
    .replace(', and you only get ', ', and you would only have got ');

/** For something you didn't do: "you could have won a knight." */
export const couldHave = result =>
  result
    .replace(/^You win /, 'you could have won ')
    .replace(/^You get /, 'you could have got ')
    .replace(/^That's checkmate. You win\.$/, 'you could have forced checkmate.')
    .replace(/^Both of you/, 'both of you');
