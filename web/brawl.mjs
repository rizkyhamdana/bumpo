import { Vector3 } from "three";
const encoder = new TextEncoder(),
  decoder = new TextDecoder();
// View adapter. Both WASM and WebSocket deliver the same Rust snapshot.
export class Match {
  constructor(api, bots = 0, seed = 0, character = 0) {
    Object.assign(this, {
      api,
      bots,
      seed,
      character,
      events: [],
      history: [],
    });
    if (api) this.start();
  }
  start() {
    this.history = [];
    this.events = [];
    this.request([this.bots, this.seed, this.character], true);
  }
  request(message, reset = false) {
    const bytes = encoder.encode(JSON.stringify(message)),
      api = this.api;
    if (bytes.length > 4096) throw new Error("Input terlalu besar");
    const offset = api.buffer();
    new Uint8Array(api.memory.buffer, offset, bytes.length).set(bytes);
    const pointer = api.update(bytes.length, reset);
    this.accept(
      JSON.parse(
        decoder.decode(new Uint8Array(api.memory.buffer, pointer, api.size())),
      ),
    );
  }
  tick(input = {}) {
    if (!this.done) this.request(input);
  }
  name(p) {
    return p.label + (p.id === this.me ? " · Kamu" : "");
  }
  accept(snapshot) {
    const { rows, event, ...state } = snapshot;
    Object.assign(this, state);
    this.done = this.time === this.end;
    if (event[0] && this.events.at(-1)?.[0] !== event[0])
      this.events.push(event);
    const bodies = rows.map((r, id) => {
      if (r[13]) r[13] = r[13].map((v) => new Vector3(...v));
      return {
        id,
        x: r[0],
        y: r[1],
        z: r[2],
        out: r[3],
        dx: r[4],
        dz: r[5],
        stun: r[6],
        pose: r[7],
        score: r[16],
        hits: r[17],
        throws: r[18],
        revenge: r[19],
        anger: [r[20]],
        label: r[21],
        bot: !!this.api && id > 0,
      };
    });
    this.players = bodies.slice(0, -2);
    this.items = bodies.slice(-2, -1);
    this.crown = bodies.at(-1);
    this.crown.owner = this.players[rows.at(-1)[10]];
    Object.assign(rows, {
      impact: this.impact,
      angle: this.angle,
      wind: this.wind,
      radius: this.radius,
      glove: this.glove,
      punch: this.punch,
      powers: this.powers,
      lids: this.lids,
      roller: this.roller,
    });
    if (this.api && this.time) this.history.push(rows);
    if (!this.api) this.history[0] = rows;
  }
}
