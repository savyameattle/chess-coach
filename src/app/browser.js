// Small helpers for the page, and saving data in this browser.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const sleep = ms => new Promise(done => setTimeout(done, ms));
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** One decimal is plenty for coordinates in a drawing. */
export const oneDecimal = number => Math.round(number * 10) / 10;

// The prefix is the app's first name. Keep it: changing it would lose everyone's saved games.
const PREFIX = 'outpost.';

/** Storage can be full or switched off. The app then works as usual, but forgets everything when it's closed. */
export const store = {
  get(key, fallback) {
    try {
      const saved = localStorage.getItem(PREFIX + key);
      return saved ? JSON.parse(saved) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Nothing to do about it.
    }
  },
};
