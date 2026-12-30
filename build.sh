#!/bin/sh
# Builds the rules, the offline page Bumpo.html and the public site in site/.
set -e
cd "$(dirname "$0")"
# Keep the folder names of this machine out of the published file.
export RUSTFLAGS="--remap-path-prefix=$PWD=. --remap-path-prefix=$HOME=~"
cargo build --manifest-path arena/Cargo.toml --locked --release --target wasm32-unknown-unknown
cp arena/target/wasm32-unknown-unknown/release/bumpo.wasm cloud/bumpo.wasm
node web/build.mjs
