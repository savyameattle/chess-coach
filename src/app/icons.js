// Icons and other small drawings.

export const TICK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.500 6.500l3 3L10.500 3"/></svg>';

export const AGAIN =
  '<button class="again" data-again><svg class="ic" viewBox="0 0 24 24"><path class="go1" d="M8 5.500v13l10.500-6.500z"/><path class="st1" d="M7 7h10v10H7z"/></svg><span>Watch it on the board</span></button>';

export const dots3 = '<span class="think" aria-hidden="true"><i></i><i></i><i></i></span>';

export const barsSVG = n =>
  `<svg class="bars" viewBox="0 0 20 16" aria-hidden="true">${[1, 2, 3, 4].map(i => `<rect x="${(i - 1) * 5}" y="${14 - i * 3.2}" width="3.600" height="${i * 3.2 + 2}" rx=".8" class="${i <= n ? 'on' : ''}"/>`).join('')}</svg>`;

export const I = {
  clock:
    '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 2.800h5"/></svg>',
  back: '<svg class="ic" viewBox="0 0 24 24"><path d="M14.500 6l-6 6 6 6"/></svg>',
  undo: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.500a5.500 5.500 0 0 1 0 11H11"/></svg>',
  list: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/></svg>',
  goal: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  info: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/><path d="M12 11.500v4.500M12 8h.01"/></svg>',
  menu: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  prev: '<svg class="ic" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  next: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  flag: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 21V4M6 4.500h11.500l-2.500 4 2.500 4H6"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
