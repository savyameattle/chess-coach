// Which buttons the coach shows under an answer: what you can do, and the questions you're most likely to have next.

const DEFAULT_WEIGHT = 50; // for a question that doesn't say how likely it is

/** The tabs to make the main button when nothing else is, best first. */
const GOOD_NEXT_STEPS = ['do', 'show', 'hint'];

/**
 * @param {Message} message
 * @param {?Tab} tab The answer you're reading.
 * @param {Array<string>} opened The keys of the tabs you've opened so far.
 * @param {Object} space
 * @param {boolean} space.isPhone
 * @param {number} space.storyRows How many lines there are under the buttons about the last moves.
 * @return {Array<{attribute: string, title: string, isMain: boolean}>}
 */
export function buttonsFor(message, tab, opened, { isPhone, storyRows }) {
  const actions = message.buttons || [];
  const isWalking = !!tab?.walk && tab.step < tab.walk.length - 1;
  const questions = rankQuestions(message.tabs || [], tab, opened);
  const room = isWalking ? 1 : roomFor(message, tab, { isPhone, storyRows });
  const buttons = [
    ...actions.map(({ act, label, isMain }) => ({
      attribute: `data-act="${act}"`,
      title: label,
      isMain: !!isMain && !isWalking,
    })),
    ...(isWalking ? [{ attribute: 'data-on', title: 'Go on', isMain: true }] : []),
    ...questions.slice(0, room).map(({ key, title }) => ({ attribute: `data-k="${key}"`, title, key, isMain: false })),
    ...(tab?.hint ? [{ attribute: 'data-hint', title: 'Show me', key: 'hint', isMain: false }] : []),
  ];
  if (!buttons.some(button => button.isMain)) {
    const main = mainButton(buttons, actions, opened);
    if (main) main.isMain = true;
  }
  return buttons.sort((a, b) => b.isMain - a.isMain);
}

/** The other questions, likeliest first. What follows from the answer you're reading goes on top. */
function rankQuestions(tabs, tab, opened) {
  const followUps = tab?.followUps || [];
  const weightOf = ({ key, weight = DEFAULT_WEIGHT }) =>
    weight + (followUps.includes(key) ? 200 : 0) - (opened.includes(key) ? 150 : 0);
  return tabs
    .slice(1) // the back arrow leads to the first one
    .filter(other => other !== tab)
    .filter(({ key, isFollowUp }) => !isFollowUp || followUps.includes(key))
    .filter(({ key, ask }) => !ask || !opened.includes(key))
    .sort((a, b) => weightOf(b) - weightOf(a));
}

/** How many questions fit without scrolling. */
function roomFor({ buttons: actions = [], tabs = [], askable }, tab, { isPhone, storyRows }) {
  const isFollowingUp = askable && tab && tab !== tabs[0];
  let room = isFollowingUp ? 2 : 3;
  if (isPhone) room = 4;
  if (!tabs.some(({ ask }) => ask)) room += 3; // only a few fixed ones, so they can all be there
  if (!askable) room += 2; // no question box
  if (askable && storyRows > 1) room -= 1;
  return Math.max(1, Math.min(room, 4) - actions.length);
}

function mainButton(buttons, actions, opened) {
  const withKey = key => buttons.find(button => button.key === key);
  if (actions.some(({ act }) => act === 'anyway')) return withKey('clue'); // playing a blunder anyway is never the main button
  if (actions.length) return buttons[0];
  return GOOD_NEXT_STEPS.filter(key => !opened.includes(key))
    .map(withKey)
    .find(Boolean);
}
