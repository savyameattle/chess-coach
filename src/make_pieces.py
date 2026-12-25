"""Turns the original piece drawings in src/art/ into src/app/pieces.js.

You only need this if you change or add drawings: python3 src/make_pieces.py

In the result, "I" stands for the dark colour and "W" for white. The app swaps in the real colours when it draws the pieces.
"""

import json
import pathlib
import re

SRC = pathlib.Path(__file__).resolve().parent
ART = SRC / 'art'

PIECE_NAMES = {'p': 'pawn', 'n': 'knight', 'b': 'bishop', 'r': 'rook', 'q': 'queen', 'k': 'king'}

CREDITS = (
    '// Piece drawings, made by make_pieces.py. Who drew them and their licences are in THIRD_PARTY.md. '
    'Meridian: Martin Sedlak, public domain. '
    'Gnome: based on original work of Max Froumentin, for the GNOME project, W3C Software Notice and License, '
    'colours changed December 2026. '
    'Chessnut: copyright 2015 Alexis Luengas, Apache 2.0, colours changed. '
    'Material: Pictogrammers, Apache 2.0, colours changed and an outline added.\n'
)


def attribute(tag, name):
    found = re.search(rf'(?:^|\s){name}="([^"]*)"', tag)
    return found[1] if found else ''


def style_of(text):
    """Reads "fill:#000;stroke:none" into a dictionary."""
    return dict(part.split(':', 1) for part in text.split(';') if ':' in part)


def shorten_numbers(text):
    """Rounds to three decimals, which is finer than anyone can see and makes the file much smaller."""

    def shorten(match):
        return f'{float(match[0]):.3f}'.rstrip('0').rstrip('.') or '0'

    return re.sub(r'-?\d*\.\d+(?:e-?\d+)?', shorten, text)


def meridian(color, piece):
    def ink(value):
        return 'none' if value == 'none' else 'I' if value == '#000000' else 'W'

    svg = (ART / 'meridian' / f'{color}{piece}.svg').read_text()
    result = ''
    for tag, attributes in re.findall(r'<(path|ellipse)\b([^>]*?)/?>', svg, re.S):
        style = style_of(attribute(attributes, 'style'))
        fill = ink(style.get('fill', 'none'))
        if fill == 'W' and float(style.get('fill-opacity', 1)) < 0.5:
            fill = 'none'
        if tag == 'path':
            shape = attribute(attributes, 'd')
        else:
            # an ellipse, written as two arcs so that everything is a path
            x, y, rx, ry = (float(attribute(attributes, name)) for name in ('cx', 'cy', 'rx', 'ry'))
            shape = f'M{x - rx} {y}a{rx} {ry} 0 1 0 {2 * rx} 0a{rx} {ry} 0 1 0 {-2 * rx} 0z'
        transform = attribute(attributes, 'transform')
        result += (
            f'<path d="{shorten_numbers(shape)}" fill="{fill}" stroke="{ink(style.get("stroke", "none"))}"'
            f' stroke-width="{shorten_numbers(style["stroke-width"])}"'
            + (f' transform="{transform}"' if transform else '')
            + '/>'
        )
    return result


def material(color, piece):
    svg = (ART / 'material' / f'{PIECE_NAMES[piece]}.svg').read_text()
    shape = attribute(re.search(r'<path([^>]*)', svg)[1].rstrip('/ '), 'd')
    if color == 'w':
        # these icons are solid, so a white piece needs a dark outline behind it
        return f'<path d="{shape}" fill="I" stroke="I" stroke-width="1.5"/><path d="{shape}" fill="W"/>'
    return f'<path d="{shape}" fill="I" stroke="I" stroke-width=".3"/>'


def plain_svg(folder, color, piece):
    """Gnome and Chessnut are already simple drawings: only the colours and the spare spaces need changing."""

    def style_to_attributes(match):
        style = style_of(match[1])
        return ' '.join(f'{key}="{style[key]}"' for key in ('fill', 'stroke', 'stroke-width') if key in style)

    svg = (ART / folder / f'{color}{piece.upper()}.svg').read_text()
    svg = re.sub(r'<!--.*?-->', '', svg, flags=re.S)
    drawing = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S)[1]
    drawing = re.sub(r'style="([^"]*)"', style_to_attributes, drawing)
    drawing = re.sub(r'"(#000|black)"', '"I"', drawing)
    drawing = re.sub(r'"(#fff|#f2f2f2|white)"', '"W"', drawing)
    drawing = re.sub(r' id="[^"]*"', '', drawing)
    drawing = re.sub(r'(?<= d=")[^"]*', lambda path: re.sub(r'\s*([A-Za-z])\s*', r'\1', path[0]), drawing)
    return '<g fill="I">' + re.sub(r'>\s+<', '><', drawing).strip() + '</g>'


pieces = [(color, piece) for color in 'wb' for piece in PIECE_NAMES]
drawn = {
    'meridian': {color + piece: meridian(color, piece) for color, piece in pieces},
    'gnome': {color + piece: plain_svg('gnome', color, piece) for color, piece in pieces},
    'chessnut': {color + piece: plain_svg('chessnut', color, piece) for color, piece in pieces},
    'material': {color + piece: material(color, piece) for color, piece in pieces},
}
code = f"{CREDITS}export const DRAWN = {json.dumps(drawn, separators=(',', ':'))};\n"
(SRC / 'app' / 'pieces.js').write_text(code, encoding='utf-8')
