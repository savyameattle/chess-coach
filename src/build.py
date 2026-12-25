"""Joins the files in src/ into one page.

Run it after any change: python3 src/build.py

Browsers don't load separate modules when a page is opened straight from the disk, so everything goes into one file.
It writes index.html, the finished app. Open it in a browser, or put it on any web host.
"""

import pathlib
import re

SRC = pathlib.Path(__file__).resolve().parent
OUT = SRC.parent

DESCRIPTION = 'Play chess with a coach that explains every move in plain words.'

# import { a, b } from './file.js';     import * as chess from '../engine/index.js';
IMPORT = re.compile(r"^import (?:\{([^}]*)\}|\* as \w+) from '([^']+)';\n", re.M)
# export { a, b } from './file.js';
REEXPORT = re.compile(r"^export \{([^}]*)\} from '([^']+)';\n", re.M)
DECLARATION = re.compile(r'^(export )?(?:async )?(?:function|const|let|class) ([\w$]+)', re.M)


def names_in(text):
    return [name.strip() for name in text.split(',') if name.strip()]


def files_needed_by(path, found=None):
    """Lists a file and everything it imports, with each file after the ones it needs."""
    found = found if found is not None else []
    code = path.read_text(encoding='utf-8')
    for _, target in IMPORT.findall(code) + REEXPORT.findall(code):
        needed = (path.parent / target).resolve()
        if needed not in found:
            files_needed_by(needed, found)
    if path not in found:
        found.append(path)
    return found


def check(paths):
    """Stops the build if an imported name doesn't exist, or if two files use the same name.

    The files share one scope once they are joined, so a repeated name would replace the first one without any warning.
    """
    owner = {}
    exported = {}
    for path in paths:
        code = path.read_text(encoding='utf-8')
        exported[path] = set()
        for export, name in DECLARATION.findall(code):
            assert name not in owner, f'{name} is in both {owner[name]} and {path.name}. Rename one of them.'
            owner[name] = path.name
            if export:
                exported[path].add(name)
    for path in paths:
        code = path.read_text(encoding='utf-8')
        for names, target in IMPORT.findall(code) + REEXPORT.findall(code):
            source = (path.parent / target).resolve()
            for name in names_in(names):
                assert source not in exported or name in exported[source], f'{path.name} imports {name}, but {target} has no such export.'


def join(paths):
    """Puts the files one after another, without the import and export lines that only make sense in separate files."""
    code = '\n'.join(path.read_text(encoding='utf-8') for path in paths)
    code = REEXPORT.sub('', IMPORT.sub('', code))
    return re.sub(r'^export ', '', code, flags=re.M)


engine_index = SRC / 'engine' / 'index.js'
engine_files = files_needed_by(engine_index)
app_files = [path for path in files_needed_by(SRC / 'app' / 'main.js') if path not in engine_files]
check(engine_files)
check(app_files)
unused = set(SRC.glob('*/*.js')) - set(engine_files) - set(app_files)
assert not unused, f"Nothing imports {', '.join(sorted(path.name for path in unused))}."

# The engine is kept separate because it also runs on its own in a background worker.
public = [name for names, _ in REEXPORT.findall(engine_index.read_text(encoding='utf-8')) for name in names_in(names)]
engine = f"const chess = (() => {{\n'use strict';\n{join(engine_files)}\nreturn {{ job, {', '.join(public)} }};\n}})();"
app = f"(() => {{\n'use strict';\n{join(app_files)}\n}})();"

page = (SRC / 'page.html').read_text(encoding='utf-8')
style = (SRC / 'style.css').read_text(encoding='utf-8')
for mark, text in {'/*STYLE*/': style, '/*ENGINE*/': engine, '/*APP*/': app}.items():
    assert page.count(mark) == 1, f'{mark} should be in page.html once'
    page = page.replace(mark, text)

page = f'''<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="{DESCRIPTION}">
{page}'''

(OUT / 'index.html').write_text(page, encoding='utf-8')
print(f'Built index.html from {len(engine_files) + len(app_files)} files ({len(page) // 1024} KB)')
