// Underlines chess words in the coach's answers and explains them when you point at or tap one.

import { GLOSSARY } from '../coach/glossary.js';
import { clamp } from '../coach/score.js';
import { escapeHtml } from '../coach/words.js';

const GLOSS_SEL = '.ans p, .leak p, .lrow p, .gl';

function glossify(root) {
  const els = root.matches && root.matches(GLOSS_SEL) ? [root] : [...root.querySelectorAll(GLOSS_SEL)];
  for (const el of els) {
    const have = new Set([...(el.closest('.view') || el).querySelectorAll('.term')].map(t => t.dataset.word)); // each word is explained once per page
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: n =>
        n.parentElement.closest('.btn, button, a, .term, h2, h3, select, .mlist')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (let node of nodes) {
      for (const { name, pattern } of GLOSSARY) {
        if (have.has(name) || !node) continue;
        const m = pattern.exec(node.nodeValue);
        if (!m) continue;
        have.add(name);
        const after = node.splitText(m.index);
        const rest = after.splitText(m[0].length);
        const b = document.createElement('span');
        b.tabIndex = 0;
        b.setAttribute('role', 'button');
        b.className = 'term';
        b.dataset.word = name;
        b.textContent = after.nodeValue;
        after.replaceWith(b);
        node = rest;
      }
    }
  }
}

export function wireTooltips() {
  let tipFor = null;
  let pinned = false;
  const HAS_TIP = '.term, .evalbar';
  const tip = () => document.getElementById('tip');
  const show = b => {
    const { title, more, word } = b.dataset;
    const entry = title ? { name: title, meaning: more } : GLOSSARY.find(({ name }) => name === word);
    if (!entry) return;
    const t = tip();
    t.innerHTML = `<b>${escapeHtml(entry.name)}</b>${escapeHtml(entry.meaning)}`;
    t.hidden = false;
    tipFor = b;
    const r = b.getBoundingClientRect();
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    let x = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8);
    let y = r.top - h - 8;
    if (y < 8) y = r.bottom + 8;
    if (r.height > 100) {
      // beside something tall
      x = r.right + 8;
      y = clamp(r.bottom - h, 8, innerHeight - h - 8);
    }
    t.style.left = `${x}px`;
    t.style.top = `${y}px`;
  };
  const hide = () => {
    const t = tip();
    if (t) t.hidden = true;
    tipFor = null;
    pinned = false;
  };
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || pinned) return;
    const b = e.target.closest && e.target.closest(HAS_TIP);
    if (b) {
      show(b);
    } else if (tipFor) hide();
  });
  document.addEventListener(
    'click',
    e => {
      const b = e.target.closest && e.target.closest(HAS_TIP);
      if (b) {
        e.stopPropagation();
        if (tipFor === b && pinned) {
          hide();
        } else {
          show(b);
          pinned = true;
        }
      } else if (tipFor) hide();
    },
    true,
  );
  document.addEventListener('focusin', e => {
    if (e.target.matches && e.target.matches(HAS_TIP)) show(e.target);
  });
  document.addEventListener('scroll', () => tipFor && hide(), true);
  let q = false;
  new MutationObserver(() => {
    if (q) return;
    q = true;
    queueMicrotask(() => {
      q = false;
      glossify(document.body);
    });
  }).observe(document.body, { childList: true, subtree: true });
}
