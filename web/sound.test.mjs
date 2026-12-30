import assert from "node:assert/strict";
import { cueReader, recipes } from "./sound.mjs";
const body = (x) => ({
  x,
  y: 0,
  z: 0,
  out: 0,
  stun: 0,
  pose: 0,
  throws: 0,
  score: 0,
});
function match() {
  const players = [body(0), body(1)];
  const game = {
    players,
    time: 100,
    end: 3600,
    punch: 0,
    crown: {},
    impact: null,
    history: [],
  };
  const moves = ["", ""],
    owners = [-1, -1],
    kicks = [0, 0];
  const read = cueReader();
  const step = (change = () => {}, ticks = 1) => {
    game.time += ticks;
    change();
    game.history = [
      moves.map((m, i) =>
        Object.assign([], { 10: owners[i], 11: m, 23: kicks[i] }),
      ),
    ];
    const cues = read(game);
    for (const { name } of cues) assert(recipes[name], "no recipe for " + name);
    return cues.map((c) => c.name);
  };
  step();
  return { game, players, moves, owners, kicks, step };
}
for (const ticks of [1, 2]) {
  const { game, players, moves, owners, kicks, step } = match();
  const [a, b] = players;
  assert.deepEqual(step(undefined, ticks), []);
  assert.deepEqual(
    step(() => ((moves[0] = "slap"), (a.pose = 18)), ticks),
    ["swing"],
  );
  assert.deepEqual(
    step(() => (a.pose = 17), ticks),
    [],
  );
  const hit = () => {
    game.impact = { time: game.time, x: 1, y: 0, z: 0, power: 9 };
    b.stun = 26;
  };
  assert.deepEqual(step(hit, ticks), ["smack"]);
  assert.deepEqual(
    step(() => (moves[0] = "lift"), ticks),
    ["lift"],
  );
  assert.deepEqual(step(undefined, ticks), []);
  assert.deepEqual(
    step(() => ((moves[0] = "throw"), a.throws++), ticks),
    ["toss"],
  );
  assert.deepEqual(
    step(() => (b.out = 120), ticks),
    ["fall"],
  );
  assert.deepEqual(
    step(() => ((b.out = 0), (b.stun = 0)), ticks),
    ["pop"],
  );
  assert.deepEqual(
    step(() => (game.crown.owner = { id: 0 }), ticks),
    ["crown"],
  );
  assert.deepEqual(
    step(() => (game.crown.owner = { id: 1 }), ticks),
    ["stolen"],
  );
  assert.deepEqual(
    step(() => (a.y += (7 / 60) * ticks), ticks),
    ["hop"],
  );
  assert.deepEqual(
    step(() => (a.y += (6.7 / 60) * ticks), ticks),
    [],
  );
  assert.deepEqual(
    step(() => (b.y += (10 / 60) * ticks), ticks),
    ["boing"],
  );
  // Being hoisted is as fast as a trampoline but must not sound like one.
  step(undefined, ticks);
  owners[1] = 0;
  assert.deepEqual(
    step(() => (b.y += (10 / 60) * ticks), ticks),
    [],
  );
  // Each kick is heard, and the last one sounds like freedom.
  game.kicks = 2;
  assert.deepEqual(
    step(() => (kicks[1] = 1), ticks),
    ["kick"],
  );
  assert.deepEqual(
    step(() => (kicks[1] = 2), ticks),
    ["escape"],
  );
  owners[1] = -1;
  kicks[1] = 0;
  step(undefined, ticks);
  assert.deepEqual(
    step(() => (game.punch = 300), ticks),
    ["button"],
  );
  assert.deepEqual(
    step(() => (game.punch = 255), ticks),
    ["glove"],
  );
  game.time = 3000 - 2 * ticks;
  step(undefined, 0);
  assert.deepEqual(step(undefined, ticks), []);
  assert.deepEqual(step(undefined, ticks), ["tick"]);
  // Announced once, on the first snapshot past the mark.
  game.finale = 480;
  game.time = game.end - 480 - ticks;
  step(undefined, 0);
  step(undefined, ticks);
  assert(step(undefined, ticks).includes("double"));
  assert(!step(undefined, ticks).includes("double"));
  a.score = 5;
  assert.deepEqual(
    step(() => (game.done = true), ticks),
    ["win"],
  );
  // A rematch restarts the clock and must stay silent.
  game.done = false;
  game.time = 0;
  assert.deepEqual(step(undefined, ticks), []);
}
