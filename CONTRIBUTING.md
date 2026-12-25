# Contributing

Fixes and ideas are welcome. For a small change, open a pull request. For a big one, open an issue first, so we can agree on it before you do the work.

To see a change, edit the files in `src`, run `python3 src/build.py`, and open `index.html`. You only need Python 3 and a browser.

## Where things are

The code is in three folders. Each one only uses the folders above it in this list, so you can change how the page looks without touching the chess.

1. **`src/engine`** knows the rules and finds good moves. It never touches the page, and runs in the background so the page doesn't freeze.
2. **`src/coach`** turns what the engine finds into words. It never touches the page either, so the tests can read everything it says.
3. **`src/app`** is what you see and click.

If you're looking for something in particular:

| To change | Look in |
| --- | --- |
| How strong the opponents are | `coach/levels.js` |
| How long they think, and how a hurry affects them | `app/thinking_time.js` |
| How moves are judged | `coach/record.js`, and `coach/grades.js` for the names |
| When it stops a blunder | `coach/blunders.js` |
| What the coach says on your turn | `coach/turn_message.js`, using the advice from `coach/advice.js` |
| What it says about a move that was played | `coach/move_messages.js` |
| How it explains the opponent | `coach/their_move.js` |
| Which questions it offers | `coach/questions.js` |
| How it understands what you type | `coach/understand.js` |
| Chess words and their meanings | `coach/glossary.js` |
| Lessons | `coach/lessons.js` |
| How the engine rates a position | `engine/evaluate.js` |
| How it looks ahead | `engine/search.js` |
| What happens when someone moves | `app/play.js` |
| Board colours and pieces | `app/look.js` |
| Everything else about the look | `style.css` |

Every file starts with a few lines on what it's for. `app/main.js` is where the app starts.

## How a turn works

1. When it's your turn, `app/play.js` asks the engine about the position.
2. `coach/turn_message.js` turns the answer into a message: a title, a few short parts and the questions you might have.
3. `app/coach_panel.js` puts that message on the page, and acts out any moves in it on the board.
4. When you move, `app/judge_move.js` asks the engine again and compares your move with the best one. If it was a blunder, the move is taken back before it counts.
5. `app/opponent.js` picks their move, and it's your turn again.

## Good to know

- The built page has everything in one file because browsers don't load separate code files when you open a page straight from your disk.
- That means all the files in `coach` and `app` share their names. If two files use the same name for something, the build stops and tells you which.
- Games are saved in the browser under names like `outpost.games`, from when the project was called Outpost. Renaming them would lose people's saved games.

The piece drawings are in `src/art`. If you change them, run `python3 src/make_pieces.py` before building.

## Tests

The tests play games and check every sentence the coach says against the board. If it says "your knight on f3", there has to be a knight there. They also ask the coach questions in many different wordings, and check that it doesn't call a good move bad or a miss a blunder.

- **On a Mac, or with [Node](https://nodejs.org):** run `sh tests/run.sh`. It takes about 10 seconds.
- **With only a browser:** run `python3 -m http.server`, then open <http://localhost:8000/tests/>.

They play the same games every time, so a failure is easy to repeat. For different games, choose another number: `SEED=5 sh tests/run.sh`.

Three more work on the real page. Each one says at the top how to run it:

- `tests/play_in_browser.js` plays a whole game by clicking.
- `tests/ask_in_browser.js` asks every question the coach offers on the way.
- `tests/draw_in_browser.js` draws arrows and checks they come and go when they should.

## Before you send a change

This part needs [Node](https://nodejs.org). It's optional, because GitHub runs the same checks on every pull request.

1. `npm install` downloads the two tools below, once.
2. `npm run format` lays the code out the same way everywhere, with [Prettier](https://prettier.io).
3. `npm run lint` looks for mistakes, with [ESLint](https://eslint.org).
4. `npm run build` and `npm test` build the page and run the tests.

Include the new `index.html` in your change, so people can still open the app without building it.
