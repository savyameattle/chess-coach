// A short message over the board. It goes away by itself, or when you next touch the board.

import { $ } from './browser.js';

let hideTimer = 0;

export function toast(text) {
  clearTimeout(hideTimer);
  const element = $('#toast') || newToast();
  const board = $('.view:not([hidden]) .s-board');
  if (board && element.parentNode !== board) board.appendChild(element);
  element.textContent = text;
  element.hidden = false;
  hideTimer = setTimeout(hideToast, Math.max(6000, text.length * 95)); // long enough to read it
}

export function hideToast() {
  clearTimeout(hideTimer);
  const element = $('#toast');
  if (element) element.hidden = true;
}

function newToast() {
  const element = document.createElement('div');
  element.id = 'toast';
  element.setAttribute('role', 'status');
  return element;
}
