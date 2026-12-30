import assert from "node:assert/strict";
import { band, hertz, moods, notesAt, steps } from "./music.mjs";
assert.equal(hertz("A4"), 440);
assert(Math.abs(hertz("C5") - 523.25) < 0.01);
assert.equal(steps, 32 * 8);
for (const mood of Object.keys(moods))
  for (let step = 0; step < steps; step++) {
    const notes = notesAt(step, mood);
    for (const { note } of notes)
      if (note) assert(hertz(note) > 60 && hertz(note) < 1100, note);
    if (step % 8 === 0) assert(notes.some((n) => n.voice === "bass"));
  }
assert(!notesAt(2, "menu").some((n) => n.voice === "snare"));
// A fake clock checks that uneven frames neither skip nor repeat steps.
const starts = [];
const param = () => ({
  setValueAtTime() {},
  exponentialRampToValueAtTime() {},
  linearRampToValueAtTime() {},
});
const node = (extra) => ({
  frequency: param(),
  gain: param(),
  Q: {},
  connect: (to) => to,
  stop() {},
  ...extra,
});
const audio = {
  currentTime: 0,
  sampleRate: 100,
  state: "running",
  destination: {},
  createGain: () => node(),
  createBiquadFilter: () => node(),
  createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  createBufferSource: () => node({ start() {} }),
  createOscillator: () => node({ start: (t) => starts.push(t) }),
};
const play = band(audio);
const run = (mood, seconds) => {
  const end = audio.currentTime + seconds;
  while (audio.currentTime < end) {
    play(mood);
    audio.currentTime += audio.currentTime % 0.1 < 0.05 ? 0.016 : 0.09;
  }
};
run("play", 10);
const beats = [...new Set(starts.map((t) => t.toFixed(4)))].map(Number);
const gaps = beats.slice(1).map((t, i) => t - beats[i]);
const eighth = 30 / moods.play.tempo;
assert(gaps.every((g) => g > eighth - 0.001 && g < eighth * 4));
const before = starts.length;
run(null, 2);
assert.equal(starts.length, before);
run("play", 1);
assert(starts.length > before);
assert(starts.slice(before).every((t) => t >= 12));
