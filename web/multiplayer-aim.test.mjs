// Run with node --experimental-websocket web/multiplayer-aim.test.mjs
// Requires an active local Bumpo server.
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { Match } from "./brawl.mjs";
import { cameraAim, positionCamera } from "./camera.mjs";
const url = process.env.MATCH_URL ?? "ws://127.0.0.1:8136/ws";
const clients = [];
const timeout = setTimeout(() => {
  throw Error("No final snapshot");
}, 80000);
function connect(id, request) {
  const ws = new WebSocket(url + "?room=" + request),
    camera = new PerspectiveCamera(),
    game = new Match(null);
  const frames = new Map();
  clients.push({ ws, frames });
  game.me = id;
  ws.onopen = () => ws.send(request + ":" + (id === 0 ? 1 : 3));
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    assert(!msg.error, msg.error);
    if (msg.count === 2) assert.deepEqual(msg.skins, [1, 3]);
    if (msg.count === 1 && id === 0 && clients.length === 1)
      connect(1, msg.code);
    if (msg.count === 2 && id === 0) ws.send("start");
    if (!msg.rows) return;
    const t = msg.time;
    frames.set(t, data);
    game.accept(msg);
    if (t === 3600) {
      if (clients.every((c) => c.frames.has(3600))) finish();
      return;
    }
    const p = game.players[id],
      sign = id === 0 ? 1 : -1;
    // Start facing each other. Turn 90 degrees while carrying the opponent.
    const side = (t >= 380 && t < 540) || (t >= 640 && t < 800);
    const rival = game.players[1 - id];
    const target = game.crown.owner ? rival : game.crown;
    const dx = target.x - p.x,
      dz = target.z - p.z;
    const yaw =
      t >= 800
        ? Math.atan2(-dx, -dz)
        : (id === 0 ? 0 : Math.PI) - (side ? Math.PI / 2 : 0);
    positionCamera(camera, id, yaw, 0, id === 0 ? 6 : 0, p);
    const look = camera.getWorldDirection(new Vector3());
    const aim = cameraAim(id, yaw);
    assert(
      (look.x * aim[0] + look.z * aim[1]) /
        (Math.hypot(look.x, look.z) * Math.hypot(...aim)) >
        0.9999,
    );
    const key = { aim };
    if (t < 800) {
      const dx = -p.x,
        dz = sign * 0.62 - p.z;
      if (Math.hypot(dx, dz) > 0.14) {
        key.x = Math.round((100 * dx) / Math.hypot(dx, dz));
        key.z = Math.round((100 * dz) / Math.hypot(dx, dz));
      }
      const slap = id ? 224 : 84,
        grab = id ? 600 : 340;
      if (t >= slap && t < slap + 6) key.slap = true;
      if (t >= grab && t < grab + 48) key.grab = true;
      if (t >= grab + 48 && t < grab + 54) key.release = true;
    } else {
      key.x = aim[0];
      key.z = aim[1];
      key.run = true;
      if (Math.hypot(rival.x - p.x, rival.z - p.z) < 1.48 && t % 32 === id * 8)
        key.slap = true;
    }
    ws.send(JSON.stringify(key));
  };
}
function finish() {
  clearTimeout(timeout);
  for (const c of clients) c.ws.close();
  const [a, b] = clients.map((c) => c.frames);
  let matched = 0;
  for (const [t, raw] of a) {
    if (!b.has(t)) continue;
    assert.equal(raw === b.get(t), true, "state mismatch at " + t);
    matched++;
  }
  console.log(
    "snapshots",
    a.size,
    b.size,
    "matched",
    matched,
    "scores",
    JSON.parse(a.get(3600))
      .rows.slice(0, 2)
      .map((r) => r[16]),
  );
  assert(matched > 1750 && a.size === matched && b.size === matched);
  for (const frames of [a, b]) {
    for (const id of [0, 1]) {
      const sign = id === 0 ? 1 : -1;
      for (const action of ["slap", "throw"]) {
        const start = action === "slap" ? (id ? 224 : 84) : id ? 648 : 388;
        const window = [...frames]
          .filter(([t]) => t >= start && t <= start + 18)
          .map(([, raw]) => JSON.parse(raw));
        const hit = window.find(
          ({ rows }) => rows[id][11] === action && rows[1 - id][6] > 0,
        );
        assert(hit, "missing P" + (id + 1) + " " + action);
        const p = hit.rows[id],
          q = hit.rows[1 - id];
        const [x, z] = action === "slap" ? [0, -sign] : [sign, 0];
        console.log(
          hit.time,
          "P" + (id + 1),
          action,
          "aim",
          p.slice(4, 6),
          "velocity",
          q.slice(8, 10),
        );
        assert(p[4] * x + p[5] * z > 0.999);
        assert(q[8] * x + q[9] * z > 8);
        assert(Math.abs(q[8] * z - q[9] * x) < 0.001);
        if (action === "throw")
          assert(
            [...frames].some(
              ([t, raw]) =>
                t > start - 45 &&
                t < start &&
                JSON.parse(raw).rows[1 - id][10] === id,
            ),
          );
      }
    }
  }
  console.log("PASS");
}
connect(0, "create");
