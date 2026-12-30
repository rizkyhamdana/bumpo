import { describe, words } from "./words.mjs";
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
const shape = (value) =>
  value && typeof value === "object"
    ? Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, shape(value[key])]),
      )
    : typeof value;
assert.deepEqual(shape(words.id), shape(words.en));

// Every kind the rules can send has a sentence, and every sentence a sender.
const rules = ["lib", "power"]
  .map((file) => read(`arena/src/${file}.rs`, "utf8"))
  .join("");
const sent = new Set();
for (const [call] of rules.matchAll(/self\.log\(([^;}]|\{[^}]*\})*?\)\s*[;}]/g))
  for (const [, kind] of call.matchAll(/"(\w+)"/g)) sent.add(kind);
assert.deepEqual([...sent].sort(), Object.keys(words.en.events).sort());
const servers =
  read("cloud/worker.js", "utf8") + read("server/src/main.rs", "utf8");
for (const kind of Object.keys(words.en.errors))
  if (kind !== "other") assert(servers.includes(`"${kind}"`), kind);

const name = (i) => ["You", "Boba"][i];
assert.equal(describe(words.en, [9, "tease", 1, 0], name), "Boba smacked you");
assert.equal(
  describe(words.en, [9, "crown", 0, 0], name),
  "You grabbed the crown",
);
assert.equal(describe(words.en, [9, "flung", 4, 4], name), "");
