// Bundles the game into one offline page, then assembles the public site.
import { build } from "esbuild";
import { indonesian } from "./indonesian.mjs";
import {
  cpSync,
  existsSync,
  readFileSync as read,
  rmSync,
  writeFileSync,
} from "node:fs";
const { outputFiles } = await build({
  entryPoints: ["web/arena.js"],
  nodePaths: ["web/node_modules"],
  bundle: true,
  write: false,
  minify: true,
});
const files = {
  GLB_DATA: "assets/characters/bumpo/bumpo_v008.glb",
  SKY_DATA: "assets/sky/SkyPunch.glb",
  CROWN_DATA: "assets/props/Crown.glb",
  PODIUM_DATA: "assets/props/Podium.glb",
  TRAPS_DATA: "assets/props/Traps.glb",
  POWERS_DATA: "assets/props/Powers.glb",
  WASM_DATA: "arena/target/wasm32-unknown-unknown/release/bumpo.wasm",
};
let script = outputFiles[0].text;
for (const [mark, path] of Object.entries(files))
  script = script.replace(mark, () => read(path, "base64"));
const license = read("web/node_modules/three/LICENSE", "utf8");
const page =
  read("web/arena.html", "utf8").replace("/*BUNDLE*/", () => script) +
  "\n<!--" +
  license +
  "-->";
writeFileSync("Bumpo.html", page);

// The static site has no match server of its own. Name one in
// cloud/address.txt (wss://…/ws), otherwise online play stays hidden.
const address = "cloud/address.txt";
const server = existsSync(address) ? read(address, "utf8").trim() : "";
if (server && !/^wss?:\/\/[\w.:-]+\/ws$/.test(server))
  throw new Error("Invalid server address: " + server);
const setup = server
  ? `window.matchServer = ${JSON.stringify(server)};`
  : "window.soloOnly = true;";
const home = 'window.homePage = "./";';
// The game page runs its own inline bundle, so scripts stay limited to this
// site and the only outside connection is the match server.
const policy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src 'self' data: blob: ${server && new URL(server).origin}`.trim(),
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");
const every = Object.entries({
  "Content-Security-Policy": policy,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}).map(([key, value]) => ({ key, value }));
const lasting = {
  key: "Cache-Control",
  value: "public, max-age=86400, stale-while-revalidate=604800",
};
rmSync("site/media", { recursive: true, force: true });
cpSync("web/landing", "site", { recursive: true });
writeFileSync(
  "site/vercel.json",
  JSON.stringify({
    headers: [
      { source: "/(.*)", headers: every },
      { source: "/(media|fonts)/(.*)", headers: [lasting] },
    ],
  }),
);
writeFileSync(
  "site/id.html",
  indonesian(read("web/landing/index.html", "utf8")),
);
writeFileSync(
  "site/game.html",
  page.replace(
    "  <header>",
    () =>
      `  <link rel="icon" type="image/png" href="media/icon.png" />\n  <script>${setup} ${home}</script>\n  <header>`,
  ),
);
