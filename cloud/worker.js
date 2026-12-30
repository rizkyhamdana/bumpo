import arena from "./bumpo.wasm";
// Speaks the same protocol as server/src/main.rs. The rules live in arena/.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SEATS = 4;
const TICK = 1000 / 60;
const SILENT = 35_000;
const LOBBY = 10 * 60_000;

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  return [...bytes].map((b) => LETTERS[b % LETTERS.length]).join("");
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/ws") return new Response("Bumpo", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket")
      return new Response("Butuh WebSocket", { status: 426 });
    const allowed = env.ORIGINS.split(",");
    if (allowed[0] !== "*" && !allowed.includes(request.headers.get("Origin")))
      return new Response("Asal tidak diizinkan", { status: 403 });
    const key = request.headers.get("CF-Connecting-IP") ?? "local";
    if (!(await env.JOINS.limit({ key })).success)
      return new Response("Terlalu sering", { status: 429 });
    const wanted = url.searchParams.get("room") ?? "";
    const fresh = wanted === "create";
    // An odd code still reaches a room, which answers that it does not exist.
    const code = fresh ? newCode() : wanted.slice(0, 16);
    url.search = "?" + new URLSearchParams({ code, fresh: fresh ? "1" : "" });
    const room = env.ROOMS.get(env.ROOMS.idFromName(code), {
      locationHint: "apac",
    });
    return room.fetch(new Request(url, request));
  },
};

export class Room {
  constructor(_, env) {
    this.env = env;
    this.players = [];
    this.waiting = new Set();
    this.countdown = 0;
    this.playing = false;
    this.rules = new WebAssembly.Instance(arena, {}).exports;
  }
  write(value) {
    const bytes = new TextEncoder().encode(value);
    // Ask for the address first: the call may grow and replace the memory.
    const at = this.rules.buffer();
    new Uint8Array(this.rules.memory.buffer, at, bytes.length).set(bytes);
    return bytes.length;
  }
  async fetch(request) {
    const { searchParams } = new URL(request.url);
    this.code = searchParams.get("code");
    const [client, socket] = Object.values(new WebSocketPair());
    socket.accept();
    if (this.waiting.size >= 8) socket.close(1013, "Penuh");
    else this.greet(socket, !!searchParams.get("fresh"));
    return new Response(null, { status: 101, webSocket: client });
  }
  // The first message names the character. Until then nobody takes a seat.
  greet(socket, fresh) {
    const guest = { socket, last: Date.now(), window: 0, rate: 0 };
    this.waiting.add(guest);
    this.sweep ??= setInterval(() => this.tidy(), 5000);
    socket.addEventListener("message", ({ data }) => {
      const now = Date.now();
      if (now - guest.window >= 1000) [guest.window, guest.rate] = [now, 0];
      if (typeof data !== "string" || data.length > 512 || ++guest.rate > 150)
        return this.drop(guest);
      guest.last = now;
      if (this.waiting.has(guest)) this.seat(guest, data, fresh);
      else this.hear(guest, data);
    });
    for (const end of ["close", "error"])
      socket.addEventListener(end, () => this.drop(guest));
  }
  seat(guest, data, fresh) {
    this.waiting.delete(guest);
    const skin = Number(data.split(":")[1] ?? 0);
    let error;
    if (!Number.isInteger(skin) || skin < 0 || skin >= SEATS)
      error = "Karakter tidak tersedia";
    else if (fresh === this.players.length > 0)
      error = fresh ? "Kode gagal dibuat" : "Kode tidak ditemukan";
    else if (this.running) error = "Pertandingan sudah dimulai";
    else if (this.players.length >= SEATS) error = "Room penuh";
    if (error) {
      guest.socket.send(JSON.stringify({ error }));
      return this.drop(guest);
    }
    // Every character plays once, so a taken one gives way to the next free.
    guest.skin = [0, 1, 2, 3]
      .map((step) => (skin + step) % SEATS)
      .find((s) => this.players.every((p) => p.skin !== s));
    this.players.push(guest);
    this.status();
  }
  hear(guest, data) {
    const id = this.players.indexOf(guest);
    if (id < 0) return;
    if (data === "start") {
      if (id === 0 && this.players.length > 1 && !this.playing) this.start();
    } else if (this.running && data[0] === "{") {
      guest.input = Date.now();
      this.rules.room_input(id, this.write(data));
    }
  }
  send(message) {
    for (const { socket } of this.players) {
      try {
        socket.send(message);
      } catch {
        // A closing socket reports itself through its close event.
      }
    }
  }
  status() {
    this.idleSince = Date.now();
    const skins = this.players.map((p) => p.skin);
    this.players.forEach(({ socket }, id) => {
      const seat = { code: this.code, id, count: skins.length, skins };
      try {
        socket.send(JSON.stringify(seat));
      } catch {}
    });
  }
  start() {
    const pinned = this.env.SEED;
    const random = crypto.getRandomValues(new Uint32Array(1))[0] % 9999;
    const seed = pinned ? Number(pinned) : random + 1;
    const cast = this.players.map((p) => p.skin);
    this.rules.room_start(this.write(JSON.stringify([cast, seed])));
    this.running = this.playing = true;
    this.countdown = 180;
    this.send('{"countdown":3}');
    let due = Date.now();
    clearInterval(this.clock);
    this.clock = setInterval(() => {
      // Timers drift. Catch up a little, but never replay a long stall.
      const now = Date.now();
      if (now - due > 100) due = now - TICK;
      for (; due <= now && this.playing; due += TICK) this.advance(now);
    }, TICK / 2);
  }
  advance(now) {
    if (this.countdown > 0) {
      if (--this.countdown % 60 === 0)
        this.send(JSON.stringify({ countdown: this.countdown / 60 }));
      return;
    }
    this.players.forEach((p, id) => {
      if (now - (p.input ?? 0) > 350) this.rules.room_idle(id);
    });
    const at = this.rules.room_tick();
    if (at) {
      const bytes = new Uint8Array(
        this.rules.memory.buffer,
        at,
        this.rules.size(),
      );
      this.send(new TextDecoder().decode(bytes));
    }
    if (this.rules.room_over()) this.rest();
  }
  // The result stays on screen and the host may ask for a rematch.
  rest() {
    this.playing = false;
    this.idleSince = Date.now();
    clearInterval(this.clock);
  }
  drop(guest) {
    this.waiting.delete(guest);
    const id = this.players.indexOf(guest);
    if (id >= 0) {
      this.players.splice(id, 1);
      this.rest();
      this.running = false;
      this.status();
    }
    try {
      guest.socket.close(1000);
    } catch {}
    if (!this.players.length && !this.waiting.size) {
      clearInterval(this.sweep);
      this.sweep = undefined;
    }
  }
  // Forgotten tabs must not keep a room, and its free quota, awake.
  tidy() {
    const now = Date.now();
    for (const g of this.waiting) if (now - g.last > 10_000) this.drop(g);
    for (const p of [...this.players]) if (now - p.last > SILENT) this.drop(p);
    if (!this.playing && now - this.idleSince > LOBBY && this.players.length) {
      this.send('{"error":"Room ditutup karena terlalu lama sepi"}');
      for (const p of [...this.players]) this.drop(p);
    }
  }
}
