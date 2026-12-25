<div align="center">

# Chess Coach

**Play chess against the computer, with a coach that explains what is going on in plain words.**

[Try it](#try-it) &nbsp;·&nbsp; [What it does](#what-it-does) &nbsp;·&nbsp; [Change it](#change-it) &nbsp;·&nbsp; [Contribute](CONTRIBUTING.md)

<p align="center">
  <a href="docs/blunder-light.gif">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/blunder-dark.gif">
      <img src="docs/blunder-light.gif" alt="A move that allows checkmate is stopped. The coach acts out the checkmate, gives a clue, and the next move gets a tick.">
    </picture>
  </a>
</p>

</div>

<br>

Bullet has been my game mode of choice on chess.com for the past two years. It was only over winter break of my sophomore year (December 2026) that I realized how harmful it had become to my chess. I couldn't think beyond one, maybe two moves. I had trained myself to love any move that was quick and threw my opponent off, instead of coming up with the really elegant, beautiful strategies that look multiple steps ahead.

I had to do something about it, so I spent about a week vibe coding and optimizing my own chess coach. I can set up my training any way I want, and it teaches me to think strategically and long term. I think it's a really cool tool, and it's helped me get much better, fast.

## What it does

It's for people who know how the pieces move but keep losing them. The coach doesn't only show the best move. It tells you which piece is in danger and why, what you can do about it, and what your opponent is up to.

### Stops you before a blunder

That's the clip above. Your move is taken back before it counts, the coach acts out what would have gone wrong, and you try again. Ask for a clue if you're stuck.

### Answers your questions

Type a question, or tap one the coach thinks you're wondering about. It answers in words and plays the moves out on the board. The chess engine on your computer does all of this. There is no AI service behind it.

<p align="center">
  <a href="docs/ask-light.gif">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/ask-dark.gif">
      <img src="docs/ask-light.gif" alt="Typing the question: what if they take my pawn? The coach answers and plays out the moves that win a bishop for a pawn.">
    </picture>
  </a>
</p>

### And the rest

<table>
<tr>
<td width="50%" valign="top">

<p align="center">
  <a href="docs/opponent-light.png">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/opponent-dark.png">
      <img src="docs/opponent-light.png" alt="The coach explains what the opponent was thinking, with arrows from their queen and bishop to a pawn">
    </picture>
  </a>
</p>

**Explains the other side.** It walks you through what your opponent was thinking, including the obvious move they didn't play.

</td>
<td width="50%" valign="top">

<p align="center">
  <a href="docs/review-light.png">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/review-dark.png">
      <img src="docs/review-light.png" alt="Looking back at a finished game, at a move the coach calls a slip">
    </picture>
  </a>
</p>

**Goes back over your games.** It picks out the moves worth another look, says what was better and why, and lets you play on from there.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<p align="center">
  <a href="docs/progress-light.png">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/progress-dark.png">
      <img src="docs/progress-light.png" alt="The Progress page: five habits that win games, with a dot for each of the last six games">
    </picture>
  </a>
</p>

**Learns what costs you games.** It finds the mistakes you keep making, turns them into lessons, and gives you a goal for the next game.

</td>
<td width="50%" valign="top">

<p align="center">
  <a href="docs/lessons-light.png">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/lessons-dark.png">
      <img src="docs/lessons-light.png" alt="Nine lessons on ways to win a piece, such as the knight fork, the pin and the skewer">
    </picture>
  </a>
</p>

**Teaches the basics.** There are short lessons on forks, pins and other tactics, and positions to practise winning.

</td>
</tr>
</table>

- **Plays at your level.** There are six opponents, from someone who has just learned the moves to the chess engine at full strength. With a clock running, they take longer over hard moves, and rush and slip when time is short, like people do.
- **Helps as much as you want.** Choose from four levels, from staying silent to showing you a good move every turn.
- **Lets you draw a plan.** Drag with the right mouse button to draw an arrow, or right-click a square to circle it. On a phone, press Arrows first.
- **Explains the jargon.** When a chess term comes up, tap it to see what it means.
- **Works without a mouse.** Press Tab until the board is outlined, then use the arrow keys and Enter. Screen readers say what is on each square.

### Make it yours

Nine boards and four sets of pieces, in light or dark.

<div align="center">

![Four of the boards, each with a different set of pieces: walnut, night, marble and forest](docs/boards.png)

</div>

## Try it

1. Press the green **Code** button at the top of this page, then **Download ZIP**, and unpack it.
2. Open `index.html` in a browser.

That's all. There is nothing to install and no account to make. Your games are saved in your browser, on your computer.

## Change it

You need Python 3 and a browser. You don't have to install anything else.

1. Edit the files in `src`.
2. Run `python3 src/build.py`. It puts them together into one page, `index.html`.
3. Open `index.html` and look at your change.

Don't edit `index.html` itself. The next build replaces it.

[CONTRIBUTING.md](CONTRIBUTING.md) shows where everything is, how a turn works, and how to run the tests.

## Licence

The code is under the [MIT licence](LICENSE): use it, change it and share it, but keep the copyright notice. The chess pieces were drawn by other people and have their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
