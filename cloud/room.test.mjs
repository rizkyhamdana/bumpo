// Run with: MATCH_URL=ws://127.0.0.1:8157/ws node cloud/room.test.mjs
import assert from "node:assert/strict";
const url = process.env.MATCH_URL ?? "ws://127.0.0.1:8157/ws";
// The public server only answers its own page. Name it to test that one.
const headers = process.env.MATCH_ORIGIN
  ? { Origin: process.env.MATCH_ORIGIN }
  : {};
const open = (room, first = room + ":0") =>
  new Promise((done) => {
    const ws = new WebSocket(url + "?room=" + room, { headers });
    const log = [];
    const seat = { ws, log, closed: false };
    seat.wait = async (test, ms = 3000) => {
      for (const end = Date.now() + ms; Date.now() < end; ) {
        const hit = log.find(test);
        if (hit) return hit;
        await new Promise((r) => setTimeout(r, 15));
      }
      assert.fail("no message, last: " + JSON.stringify(log.at(-1)));
    };
    ws.onmessage = ({ data }) => log.push(JSON.parse(data));
    ws.onclose = () => ((seat.closed = true), done(seat));
    ws.onerror = () => done(seat);
    ws.onopen = () => (ws.send(first), done(seat));
  });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const host = await open("create", "create:1");
const { code } = await host.wait((m) => m.code);
assert.match(code, /^[A-Z2-9]{7}$/);
const guests = [];
for (let i = 0; i < 3; i++) {
  guests.push(await open(code, code + ":1"));
  await guests[i].wait((m) => m.count === i + 2);
}
assert.deepEqual(guests[2].log.at(-1).skins, [1, 2, 3, 0]);
const text = async (room, first) =>
  (await (await open(room, first)).wait((m) => m.error)).error;
assert.equal(await text(code), "Room penuh");
assert.equal(await text("ZZZZZZZ"), "Kode tidak ditemukan");
assert.equal(await text("create", "create:9"), "Karakter tidak tersedia");

// Only the host starts, and nobody joins a running match.
guests[0].ws.send("start");
await pause(300);
assert(!host.log.some((m) => "countdown" in m));
host.ws.send("start");
await host.wait((m) => m.countdown === 3);
const [first] = await Promise.all(
  [host, ...guests].map((p) => p.wait((m) => m.rows, 5000)),
);
assert.deepEqual(
  first.rows.slice(0, 4).map((r) => r[21]),
  ["Mimi", "Boba", "Piko", "Bumpo"],
);
assert.equal(await text(code), "Pertandingan sudah dimulai");

// Rubbish is ignored or ends one connection, never the match.
for (const junk of ["{", '{"x":9e9}', '{"aim":5}', "[]", "{}", '{"x":null}'])
  guests[0].ws.send(junk);
guests[1].ws.send("x".repeat(600));
await host.wait((m) => m.count === 3);
for (let i = 0; i < 40 && !guests[1].closed; i++) await pause(50);
assert(guests[1].closed);
guests[0].ws.send("ping");
await pause(100);
assert(!guests[0].closed);

// A flood closes the sender only. The next seat becomes host when one leaves.
for (let i = 0; i < 200; i++) guests[2].ws.send("ping");
await host.wait((m) => m.count === 2);
host.ws.close();
const alone = await guests[0].wait((m) => m.count === 1);
assert.equal(alone.id, 0);
guests[0].ws.close();
await pause(200);
assert.equal(await text(code), "Kode tidak ditemukan");
console.log("PASS rooms");
process.exit(0);
