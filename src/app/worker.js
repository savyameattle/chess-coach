// Runs the engine in the background, so the page never freezes while it thinks.

import * as chess from '../engine/index.js';
import { $ } from './browser.js';

const START_WITHIN = 2500; // ms

// The engine has its own script on the page. The worker gets a copy of it, and answers each message with chess.job.
const ANSWER_MESSAGES = `
self.onmessage = event => {
  const { id, request } = event.data;
  let answer;
  try {
    answer = chess.job(request);
  } catch (error) {
    answer = { error: String(error) };
  }
  self.postMessage({ id, answer });
};`;

let worker = null;
let hasAnswered = false;
let lastId = 0;
const waiting = new Map(); // the requests the worker hasn't answered yet, by id: { request, done }

export function startEngine() {
  try {
    const code = $('#engine-source').textContent + ANSWER_MESSAGES;
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  } catch {
    worker = null; // some browsers don't allow it on a page that was opened from the disk
    return;
  }
  worker.onmessage = ({ data: { id, answer } }) => {
    hasAnswered = true;
    if (!waiting.has(id)) return;
    const { done } = waiting.get(id);
    waiting.delete(id);
    done(answer);
  };
  worker.onerror = stopWorker;
  const giveUp = setTimeout(() => {
    if (!hasAnswered) stopWorker();
  }, START_WITHIN);
  askEngine('ping').then(() => clearTimeout(giveUp));
}

/** The worker doesn't work here, so the engine runs on the page itself. */
function stopWorker() {
  if (!worker) return;
  worker.terminate();
  worker = null;
  const unanswered = [...waiting.values()];
  waiting.clear();
  for (const { request, done } of unanswered) answerHere(request, done);
}

function answerHere(request, done) {
  // The short wait lets the page draw first.
  setTimeout(() => {
    try {
      done(chess.job(request));
    } catch (error) {
      done({ error: String(error) });
    }
  }, 16);
}

/** Asks the engine for something. `kind` is one of the jobs in engine/jobs.js. */
export function askEngine(kind, fen, moves = [], opts = {}) {
  const request = { kind, fen, moves, opts };
  return new Promise(done => {
    if (!worker) {
      answerHere(request, done);
      return;
    }
    const id = ++lastId;
    waiting.set(id, { request, done });
    worker.postMessage({ id, request });
  });
}
