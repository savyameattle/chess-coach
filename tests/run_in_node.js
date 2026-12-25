// Runs test files with Node: node tests/run_in_node.js "var SEED = 71;" tests/common.js tests/rules.js
// They all share one scope, as they do in a browser, so a test can use everything in common.js.

import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const read = path => readFileSync(path, 'utf-8');
Object.assign(globalThis, { read, print: console.log });

const [settings, ...files] = process.argv.slice(2);
runInThisContext(settings);
for (const filename of files) runInThisContext(read(filename), { filename });
