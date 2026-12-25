# Other people's work in Chess Coach

The chess pieces were drawn by other people, who allow anyone to use them. The MIT licence in `LICENSE` covers the rest of the project, not these drawings. If you share a copy of Chess Coach, keep this file and the `licences` folder with it.

| Pieces | Drawn by | Licence | What was changed |
| --- | --- | --- | --- |
| Meridian | [Martin Sedlák](https://github.com/kmar/chess_svg_piece_sets), who says the design is copied from a 1952 German newspaper | [Public domain](licences/Meridian-public-domain.txt) | The dark colour |
| Gnome | Based on original work of Max Froumentin, for the [GNOME project](https://gitlab.gnome.org/GNOME/gnome-chess) | [W3C Software Notice and License](licences/W3C-Gnome-pieces.html) | The dark colour, in December 2026 |
| Chessnut | [Alexis Luengas](https://github.com/LexLuengas/chessnut-pieces), copyright 2015 | [Apache 2.0](licences/Apache-2.0.txt) | The colours |
| Material | [Pictogrammers](https://pictogrammers.com/library/mdi/), from Material Design Icons 7.4.47 | [Apache 2.0](licences/Apache-2.0.txt) | The colours, and an outline on the white pieces |

The drawings these were made from are in `src/art`. Chessnut's are a compressed copy of the artist's files; the others are unchanged.

## Font

[Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) is loaded from Google Fonts. It isn't included here. Its licence is the SIL Open Font License 1.1.

## Formulas and numbers

- How much each square is worth to each piece mostly follows Tomasz Michniewski's [Simplified Evaluation Function](https://www.chessprogramming.org/Simplified_Evaluation_Function).
- Turning a score into a chance of winning, and into a mark for each move, uses the formulas [Lichess publishes](https://lichess.org/page/accuracy).

Chess Coach isn't connected to any of these people or projects.
