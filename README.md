# Bumpo

A 3D crown-grabbing party game that runs in the browser. Four characters slap, lift and throw each other for 60 seconds. Whoever holds the crown longest wins, and the last 10 seconds count twice.

**[Play the demo](https://bumpo.rizkyhamdana.my.id)** · needs a keyboard, nothing to install · English and Indonesian

This repository holds the browser demo. The full game with five party games is a free download for Mac and Windows on the [releases page](https://github.com/rizkyhamdana/bumpo/releases/latest).

![A Bumpo match in progress](web/landing/media/gameplay.jpg)

## What's in the game

- Solo against one to three bots with different play styles, or online with 2 to 4 people through a room code.
- Traps, hills and props are shuffled every match: trapdoors, a rolling ball, a giant glove, a mallet, a fan and a trampoline.
- Three power-ups: a spring glove, a banana peel and rocket boots.
- Three cameras: third person, first person and the arena from above.
- Music and every sound effect are generated in code, with no recordings.

| Key | Action |
|---|---|
| W A S D, Shift, Space | Move, run, jump |
| Space, repeatedly | Break free when lifted |
| Q | Use power-up |
| Left click | Slap |
| Hold E, then release | Lift, throw |
| Right click + drag | Turn the camera |
| V, H | Switch camera, show all controls |

## How it works

All the rules live in one Rust crate: movement, collisions, ragdolls, traps, bots and scoring, calculated 60 times a second. The same crate is used in three places:

```
arena/   game rules (Rust)
 ├─ WebAssembly in the browser  → solo play
 ├─ server/  Rust + axum        → online on a local network
 └─ cloud/   Durable Objects    → online on Cloudflare, one object per room

web/     rendering (Three.js), camera, sound and the home page
assets/  GLB models from Blender
```

The browser only sends input and draws the result. Online positions, hits and scores are decided on the server. If someone leaves mid-match a bot plays on for them, and a dropped connection gets its seat back.

A few things worth a look:

- [`arena/src/layout.rs`](arena/src/layout.rs) builds random arenas that stay fair. Its test checks 9,999 seeds for 2 to 4 players.
- [`arena/src/doll.rs`](arena/src/doll.rs) is an 11-point ragdoll using Verlet integration.
- [`web/smooth.mjs`](web/smooth.mjs) turns 30 uneven snapshots a second into smooth motion.
- [`web/sound.mjs`](web/sound.mjs) and [`web/music.mjs`](web/music.mjs) create the sounds and songs with Web Audio.
- [`web/words.mjs`](web/words.mjs) holds both languages. The rules send events rather than sentences, so two players in one room can each read their own language.
- [`web/multiplayer-aim.test.mjs`](web/multiplayer-aim.test.mjs) plays a full match with two clients and compares every snapshot.

## Run it yourself

You need stable Rust, Node.js 22 and the WebAssembly target.

```sh
rustup target add wasm32-unknown-unknown
npm ci --prefix web
./build.sh
```

Open `Bumpo.html` to play solo. To play online on your own network:

```sh
cargo run --locked --manifest-path server/Cargo.toml
```

Then open `http://127.0.0.1:8136` in two tabs, create a room and enter its code.

## Tests

```sh
cargo test --locked --manifest-path arena/Cargo.toml
cargo test --locked --manifest-path server/Cargo.toml
npm test --prefix web
```

The multiplayer test needs a running server with a fixed arena:

```sh
BUMPO_SEED=0 cargo run --locked --manifest-path server/Cargo.toml
node web/multiplayer-aim.test.mjs
```

## Copyright

© 2026 [Rizky Hamdana](https://rizkyhamdana.my.id). You may read the code and view the characters and assets, but not reuse or redistribute them without permission. Three.js is under the MIT licence.
