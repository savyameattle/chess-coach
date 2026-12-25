// What `npm run lint` looks for: mistakes, and a few habits that keep the code easy to read.

import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['old_versions/', 'look_options/'] },
  js.configs.recommended,
  {
    rules: {
      'curly': ['error', 'multi-line'],
      'eqeqeq': ['error', 'always', { null: 'ignore' }],
      'no-nested-ternary': 'error',
      'no-shadow': 'error',
      'prefer-const': 'error',
    },
  },
  { files: ['src/**'], rules: { 'no-var': 'error' } },
  { files: ['src/engine/**'], languageOptions: { globals: { performance: 'readonly', preciseTime: 'readonly' } } },
  { files: ['src/app/**', 'tests/*_in_browser.js'], languageOptions: { globals: globals.browser } },
  { files: ['tests/run_in_node.js'], languageOptions: { globals: globals.node } },
  // The tests share one scope with the coach's code and with tests/common.js, so every name they use looks unknown here.
  {
    files: ['tests/*.js'],
    ignores: ['tests/*_in_browser.js', 'tests/run_in_node.js'],
    languageOptions: { sourceType: 'script' },
    rules: { 'no-undef': 'off', 'no-unused-vars': ['error', { vars: 'local' }] },
  },
];
