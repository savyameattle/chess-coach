// Sounds, made by the browser. There are no sound files.

import { settings } from './settings.js';

let audio = null;

/** Plays 'move', 'capture', 'check' or 'end'. */
export function playSound(kind, volume = 1) {
  if (!settings.sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    knock(kind === 'capture' ? { pitch: 900, volume: 0.9 * volume } : { pitch: 1400, volume: 0.55 * volume });
    if (kind === 'check') beep(880);
    if (kind === 'end') beep(523);
  } catch {
    // No sound here. The game goes on without it.
  }
}

/** A piece landing on the board: a very short burst of noise that dies away. */
function knock({ pitch, volume }) {
  const length = Math.floor(audio.sampleRate * 0.06);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;

  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = 1.2;
  const gain = audio.createGain();
  gain.gain.value = volume;
  noise.connect(filter).connect(gain).connect(audio.destination);
  noise.start();
}

function beep(pitch) {
  const now = audio.currentTime;
  const tone = audio.createOscillator();
  tone.frequency.value = pitch;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
  tone.connect(gain).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.26);
}
