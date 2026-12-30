import { glider } from "./smooth.mjs";
import assert from "node:assert/strict";
const snapshot = (time, x = time / 10, extra = {}) =>
  Object.assign(
    [[x, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, "", 0, null]],
    { angle: time * 0.048, radius: 10, powers: { gifts: [], shots: [] } },
    extra,
  );
// Uneven arrivals, 60 frames a second: steps on screen stay nearly even.
const glide = glider();
const delays = [0, 9, 2, 14, 0, 6, 11, 3];
const arrivals = Array.from({ length: 150 }, (_, i) => ({
  time: 2 * i,
  at: (i * 1000) / 30 + delays[i % delays.length],
}));
const seen = [];
for (let now = 0; now < 4800; now += 1000 / 60) {
  while (arrivals[0]?.at <= now) {
    const { time } = arrivals.shift();
    glide.push(time, snapshot(time));
  }
  seen.push(glide.at(1 / 60)[0][0]);
}
const steps = seen.slice(60).map((x, i) => x - seen[i + 59]);
assert(
  steps.every((s) => s > 0.05 && s < 0.15),
  String(steps.slice(0, 20)),
);

// A respawn is a cut, not a slide across the arena.
const cut = glider();
cut.push(0, snapshot(0, -8));
cut.push(2, snapshot(2, 0));
for (let i = 0; i < 5; i++) assert([-8, 0].includes(cut.at(1 / 60)[0][0]));

// The next match starts at zero again, and a long stall ends on the last frame.
cut.push(0, snapshot(0, 3));
assert.equal(cut.at(1 / 60)[0][0], 3);
cut.push(2, snapshot(2, 3.2));
for (let i = 0; i < 90; i++) cut.at(1 / 60);
assert.equal(cut.at(1 / 60)[0][0], 3.2);
