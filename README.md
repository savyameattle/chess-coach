<div align="center">

# Chess Coach

**A chess trainer that stops you before you blunder, explains why in plain words, and teaches you to play with a plan.**

[Try it](#try-it) &nbsp;·&nbsp; [What it does](#what-it-does) &nbsp;·&nbsp; [Set up your training](#set-up-your-training) &nbsp;·&nbsp; [Change it](#change-it) &nbsp;·&nbsp; [Contribute](CONTRIBUTING.md)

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

Chess Coach is a chess app that runs in your browser. You play against the computer, and a coach watches every move. It tells you which piece is in danger and why, what you can do about it, and what your opponent is up to. After the game, it goes back over your mistakes and turns them into lessons.

It's for people who know how the pieces move but keep losing them, and for people who play so fast that they've stopped looking ahead.

It's free, there is nothing to install, and it works offline.

## Why I built it

Bullet has been my game mode of choice on Chess.com for the past two years. It was only over winter break of my sophomore year (December 2026) that I realized how harmful it had become to my chess. I couldn't think beyond one, maybe two moves. I had trained myself to love any move that was quick and threw my opponent off, instead of coming up with the really elegant, beautiful strategies that look multiple steps ahead.

I had to do something about it, so I spent about a week vibe coding and optimizing my own chess coach. I can [set up my training any way I want](#set-up-your-training), and it teaches me to think strategically and long term. I think it's a really cool tool, and it's helped me get much better pretty fast.

## What it does

### Stops you before a blunder

That's the clip at the top. Your move is taken back before it counts, the coach acts out what would have gone wrong, and you try again. Ask for a clue if you're stuck, or play the move anyway.

### Gives you a plan

When nothing is in danger and there is nothing to win, the coach suggests a move and tells you what it's for. Ask "What's my plan?" and you get a short checklist for the position:

- **Opening:** a pawn in the centre, knights and bishops out, king castled, rooks protecting each other.
- **Middlegame:** which pieces nothing protects (yours and theirs), which of your pieces has the fewest squares to go to, and where a rook would have an open file.
- **Endgame:** how far your king is from the middle, which pawn to push, and whether to trade pieces or pawns.

### Answers your questions

Type a question, or tap one the coach thinks you're wondering about. You can ask things like "what if they take my pawn?" It answers in words and plays the moves out on the board. The answers come from a chess engine running on your computer. There is no AI service behind it.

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

**Learns what costs you games.** It looks at your last ten games, shows the three habits that cost you most, and makes the worst one your goal for the next game. Positions you got wrong come back as lessons.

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

**Teaches the basics.** There are nine short lessons on ways to win a piece or give checkmate, such as forks and pins, and six positions to play out against the computer.

</td>
</tr>
</table>

- **Lets you draw a plan.** Drag with the right mouse button to draw an arrow, or right-click a square to circle it. On a phone, press Arrows first.
- **Explains the jargon.** When a chess term comes up, tap it to see what it means.
- **Works without a mouse.** Press Tab until the board is outlined, then use the arrow keys and Enter. Screen readers say what is on each square.

## Set up your training

You choose four things before a game, and you can change the first three while you play.

**Your opponent.** There are six, from Wren, who has just learned the rules and gives something away every other move, to Atlas, the chess engine at full strength.

**How much the coach helps.**

| Setting | What the coach does |
| --- | --- |
| Just play | Says nothing during the game unless you ask for a hint. You go over the game together afterwards. |
| Warn me | Speaks up when something of yours is in danger, and stops you before a blunder. |
| Guide me | Does the same, and suggests a plan every turn with the reason behind it. |
| Show me | Does the same, acts the ideas out on the board, and shows you the strongest move. |

**The clock.** Play with no limit, or with 5, 10, 20 or 30 minutes each, or set your own time. The clock waits while you read what the coach says. If you pick less than 5 minutes each, counting the time added per move, the app warns you that it's too fast to learn from. Opponents use the clock like people do: they take longer over hard moves, and rush and slip when time is short.

**Your colour.** White, black or random.

### Boards and pieces

Nine boards and four sets of pieces, in light or dark.

<div align="center">

![Four of the boards, each with a different set of pieces: walnut, night, marble and forest](docs/boards.png)

</div>

## Try it

1. Press the green **Code** button at the top of this page, then **Download ZIP**, and unpack it.
2. Open `index.html` in a browser.

That's all. There is nothing to install and no account to make.

Your last 40 games are saved in your browser, on your computer. Clearing your browser's data deletes them.

## Change it

You need Python 3 and a browser. You don't have to install anything else.

1. Edit the files in `src`.
2. Run `python3 src/build.py`. It puts them together into one page, `index.html`.
3. Open `index.html` and look at your change.

Don't edit `index.html` itself. The next build replaces it.

It's all plain JavaScript, including the chess engine. The tests play whole games and check what the coach says against the board: if it says "your knight on f3", there has to be a knight there.

[CONTRIBUTING.md](CONTRIBUTING.md) shows where everything is, how a turn works, and how to run the tests.

## Licence

The code is under the [MIT licence](LICENSE): use it, change it and share it, but keep the copyright notice. The chess pieces were drawn by other people and have their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
