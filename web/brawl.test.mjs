import { Match } from "./brawl.mjs";
import { cast } from "./cast.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const {
  instance: { exports: api },
} = await WebAssembly.instantiate(
  readFileSync("arena/target/wasm32-unknown-unknown/release/bumpo.wasm"),
);

for (let round = 1; round < cast.length; round++) {
  const game = new Match(api, round, 1, round);
  assert.equal(game.players.length, round + 1);
  assert.equal(game.end, 3600);
  assert.deepEqual(
    game.players.slice(1).map((p) => p.label),
    game.players.slice(1).map((p) => cast[(round + p.id) % cast.length].name),
  );
  while (!game.done) {
    const t = game.time;
    game.tick({
      z: t < 50 ? -1 : 0,
      run: false,
      grab: false,
      slap: t % 32 === 0,
    });
    for (const p of game.players) assert.ok(Number.isFinite(p.x));
  }
  const total = game.players.reduce((s, p) => s + p.score, 0);
  assert.ok(total > 0 && total <= game.end + game.finale);
  assert.equal(game.history.length, game.end);

  console.log(round + 1, game.time, total);
}
