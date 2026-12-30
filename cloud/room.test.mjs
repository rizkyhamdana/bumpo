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
assert.equal(await text(code), "full");
assert.equal(await text("ZZZZZZZ"), "missing");
assert.equal(await text("create", "create:9"), "character");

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
assert.equal(await text(code), "running");

// Rubbish is ignored or ends one connection, never the match.
for (const junk of ["{", '{"x":9e9}', '{"aim":5}', "[]", "{}", '{"x":null}'])
  guests[0].ws.send(junk);
const row = (seat, i) => seat.log.findLast((m) => m.rows).rows[i];
const until = async (test, ms = 3000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(20))
    if (test()) return;
  assert.fail("never happened: " + test);
};
guests[1].ws.send("x".repeat(600));
await until(() => guests[1].closed);
await until(() => row(host, 2)[26]);
guests[0].ws.send("ping");
await pause(100);
assert(!guests[0].closed);

// The match goes on with a bot, and only the right key takes the seat back.
const { key } = guests[1].log.find((m) => m.key);
assert(!host.log.some((m) => m.key === key));
assert.equal(await text(code, code + ":2:WRONGKEYWRONGKEY"), "running");
const back = await open(code, `${code}:2:${key}`);
await back.wait((m) => m.rows);
await until(() => !row(host, 2)[26]);
const { time } = back.log.at(-1);
await until(() => back.log.at(-1).time > time + 20);
// A second connection with the same key replaces the first.
const again = await open(code, `${code}:2:${key}`);
await again.wait((m) => m.rows);
await until(() => back.closed);
assert(!row(host, 2)[26]);

// A flood closes the sender only. Leaving does not end it for the others.
for (let i = 0; i < 200; i++) guests[2].ws.send("ping");
await until(() => row(host, 3)[26]);
host.ws.close();
await until(() => row(guests[0], 0)[26]);
if (process.env.FULL_MATCH) {
  for (const { ws } of [guests[0], again])
    setInterval(() => ws.readyState === 1 && ws.send("ping"), 5000);
  // The next seat may start the rematch, with only the people still here.
  await guests[0].wait((m) => m.rows && m.time === m.end, 70000);
  again.ws.send("start");
  await pause(300);
  assert(!again.log.at(-1).countdown);
  guests[0].ws.send("start");
  await again.wait((m) => m.count === 2);
  assert.deepEqual(again.log.findLast((m) => m.code).skins, [2, 3]);
  assert.equal(again.log.findLast((m) => m.code).id, 1);
  await again.wait((m) => m.rows?.length === 4, 6000);
}
again.ws.close();
guests[0].ws.close();
await pause(300);
assert.equal(await text(code), "missing");
console.log("PASS rooms");
process.exit(0);
