import { armsOnly, cast, wardrobe, animator } from "./cast.mjs";
import { cameraAim, positionCamera } from "./camera.mjs";
import { cueReader, speaker } from "./sound.mjs";
import { band } from "./music.mjs";
import { buildSky } from "./sky.js";
import { buildPowers, buildTraps, crownLight } from "./props.js";
import { CHEER, buildCeremony, podiumRows } from "./ceremony.js";
import { rig } from "./ragdoll.mjs";
import { glider } from "./smooth.mjs";
import { Match } from "./brawl.mjs";
import { describe, languages, preferred, remember, words } from "./words.mjs";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
async function boot() {
  const bytes = (s) => Uint8Array.from(atob(s), (v) => v.charCodeAt(0)).buffer;
  const { instance } = await WebAssembly.instantiate(bytes("WASM_DATA"));
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const ai = instance.exports;
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  document.body.append(renderer.domElement);
  const scene = new T.Scene(),
    overview = new T.OrthographicCamera(-9, 9, 6, -6, 0.1, 80);
  const follow = new T.PerspectiveCamera(65, 1, 0.055, 90);
  let cam = overview,
    view = 0,
    yaw = 0,
    pitch = 0,
    zoom = 6,
    liftBlend = 0,
    bots = 3,
    chosen = 0,
    menuTime = 0,
    glowTime = 0,
    panelShift = 0;
  try {
    chosen = Math.max(
      0,
      cast.findIndex((c) => c.name === localStorage.getItem("bumpo.cast")),
    );
  } catch {}
  overview.position.set(0, 19, 20);
  overview.lookAt(0, 0.6, 0);
  function resize() {
    const h = Math.max(15, (26 * innerHeight) / innerWidth),
      w = (h * innerWidth) / innerHeight;
    Object.assign(overview, {
      top: h / 2,
      bottom: -h / 2,
      left: -w / 2,
      right: w / 2,
    });
    overview.updateProjectionMatrix();
    follow.aspect = innerWidth / innerHeight;
    follow.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  resize();
  window.onresize = resize;
  const sun = new T.DirectionalLight(0xffefd9, 2.65);
  sun.position.set(-8, 11, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.018;
  Object.assign(sun.shadow.camera, {
    left: -13,
    right: 13,
    top: 13,
    bottom: -13,
  });
  sun.shadow.camera.updateProjectionMatrix();
  const rim = new T.DirectionalLight(0xffd1ab, 1.15);
  rim.position.set(4, 5, -9);
  scene.add(sun, rim, new T.HemisphereLight(0xe6f6ff, 0x9486dc, 1.12));
  const ink = 0x1b2a42,
    ice = 0xc4def3,
    yellow = 0xffbe33;
  const palette = [0x20d4b2, 0x419ffd, 0xab7afb, 0xff674a],
    mats = new Map(),
    geos = new Map();
  function box(x, y, z, w, h, d, color, round = 0, parent = scene) {
    const k = [w, h, d, round].join();
    if (!geos.has(k))
      geos.set(
        k,
        round
          ? new RoundedBoxGeometry(w, h, d, 2, round)
          : new T.BoxGeometry(w, h, d),
      );
    if (!mats.has(color))
      mats.set(color, new T.MeshStandardMaterial({ color }));
    const o = new T.Mesh(geos.get(k), mats.get(color));
    o.position.set(x, y, z);
    o.receiveShadow = true;
    o.castShadow = h > 0.08;
    parent.add(o);
    return o;
  }
  const $ = (s) => document.querySelector(s),
    modal = $("#modal"),
    panel = $("section");
  // Who plays in each slot. Every character appears at most once.
  const character = (i) => cast[room?.skins?.[i] ?? (chosen + i) % cast.length];
  const hex = (c) => "#" + c.hat.toString(16).padStart(6, "0");
  const css = (i) => hex(character(i));
  const keymap = (list) =>
    list.map(([k, does]) => `<div><kbd>${k}</kbd> ${does}</div>`).join("");
  let help = false;
  function group() {
    const o = new T.Group();
    scene.add(o);
    return o;
  }
  function disk(parent, x, y, z, r, h, color) {
    const m = new T.Mesh(
      new T.CylinderGeometry(r, r, h, 40),
      new T.MeshStandardMaterial({ color }),
    );
    parent.add(m);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    return m;
  }
  const deck = group();
  box(0, -0.64, 0, 12.6, 0.8, 8.8, 0x372875, 0.3, deck);
  box(0, -0.29, 0, 12.45, 0.42, 8.65, 0xff9861, 0.18, deck);
  box(0, -0.125, 0, 12.14, 0.24, 8.14, 0xffefd1, 0.1, deck);
  for (let i = -5; i <= 5; i++)
    for (const z of [-4.13, 4.13])
      box(i, -0.04, z, 0.74, 0.1, 0.18, 0xffedba, 0.04, deck);
  const pad = group(),
    fan = group(),
    rotor = group(),
    arm = group();
  disk(pad, 0, 0.06, 0, 1, 0.12, 0x6442bd);
  disk(pad, 0, 0.14, 0, 0.82, 0.06, 0xf853ab);
  for (let i of [-1, 1])
    box(i * 0.18, 0.18, 0, 0.46, 0.04, 0.11, 0xffefda, 0, pad).rotation.y =
      -i * 0.55;
  disk(fan, 0, 0.08, 0, 0.9, 0.16, ink);
  fan.add(rotor);
  for (let i = 0; i < 3; i++)
    box(0, 0.19, 0, 1.55, 0.09, 0.21, 0x57e3fb, 0.045, rotor).rotation.y =
      (i * Math.PI) / 3;
  const drawSky = await buildSky(bytes("SKY_DATA"), scene, deck, arm, box);
  const drawTraps = await buildTraps(bytes("TRAPS_DATA"), scene);
  const drawPowers = await buildPowers(bytes("POWERS_DATA"), scene);
  const shine = crownLight(scene);
  const ceremony = await buildCeremony(bytes("PODIUM_DATA"), scene);
  const items = [group()],
    crown = group();
  const ball = new T.Mesh(
    new T.SphereGeometry(0.38, 24, 16),
    new T.MeshStandardMaterial({ color: 0x5224ab }),
  );
  ball.position.y = 0.38;
  items[0].add(ball);
  for (let i = -1; i <= 1; i++)
    disk(items[0], i * 0.11, 0.742, i === 0 ? 0.12 : -0.04, 0.05, 0.03, ink);
  const regalia = await new GLTFLoader().parseAsync(bytes("CROWN_DATA"), "");
  regalia.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    // The prize should stay bright on its shaded side too.
    o.material.emissive.copy(o.material.color).multiplyScalar(0.22);
  });
  crown.add(regalia.scene);
  const glb = await new GLTFLoader().parseAsync(bytes("GLB_DATA"), "");
  const shade = document.createElement("canvas");
  shade.width = shade.height = 96;
  const ctx = shade.getContext("2d");
  const fade = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  fade.addColorStop(0, "#171039ed");
  fade.addColorStop(0.55, "#24164786");
  fade.addColorStop(1, "#29195300");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 96, 96);
  const shadeMap = new T.CanvasTexture(shade);
  const actors = cast.map(() => {
    const root = group(),
      model = clone(glb.scene);
    root.add(model);
    model.scale.setScalar(0.48);
    model.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        o.castShadow = true;
        o.material = o.material.clone();
      }
    });
    const ring = group();
    const halo = new T.Mesh(
      new T.TorusGeometry(0.55, 0.026, 8, 40),
      new T.MeshBasicMaterial(),
    );
    const contact = new T.Mesh(
      new T.PlaneGeometry(1.72, 1.72),
      new T.MeshBasicMaterial({
        map: shadeMap,
        transparent: true,
        depthWrite: false,
      }),
    );
    halo.rotation.x = contact.rotation.x = -Math.PI / 2;
    ring.add(contact, halo);
    const dress = wardrobe(model),
      motion = animator(model, glb.animations),
      arms = armsOnly(model);
    const tag = document.createElement("span");
    $("#labels").append(tag);
    return {
      root,
      model,
      ring,
      halo,
      contact,
      dress,
      motion,
      arms,
      tag,
      rig: rig(model),
    };
  });
  let game = new Match(ai),
    state = "menu",
    historyIndex = 0,
    primary,
    acc = 0,
    volume = true;
  let lang, t;
  function speakIn(next) {
    lang = next;
    t = words[lang];
    document.documentElement.lang = lang;
    $("#hint").innerHTML =
      keymap(t.hints) + `<div class=more><kbd>H</kbd> ${t.allKeys}</div>`;
    $("#help").innerHTML = keymap(t.controls);
  }
  speakIn(preferred());
  // Alone you are simply "You". Online everyone also needs their character.
  const mine = (i) => i === (game.me ?? 0);
  const nameOf = (p) =>
    game.api
      ? mine(p.id)
        ? t.you
        : p.label
      : p.label + (mine(p.id) ? " · " + t.you : p.bot ? " · bot" : "");
  const news = (event) =>
    describe(t, event, (i) => (mine(i) ? t.you : game.players[i]?.label));
  const [, , hillRadius, hillHeight] = game.hill;
  const ground = (x, z) => {
    const [hillX, hillZ] = game.hill;
    const away = Math.hypot(Math.abs(x) - hillX, z - hillZ);
    return hillHeight * Math.max(0, 1 - away / hillRadius);
  };
  const hills = [-1, 1].map((side) => {
    const hill = group();
    const mound = new T.Mesh(
      new T.ConeGeometry(hillRadius, hillHeight, 48),
      new T.MeshStandardMaterial({ color: 0x39bfb5 }),
    );
    mound.position.y = hillHeight / 2;
    mound.receiveShadow = true;
    hill.add(mound);
    for (const ratio of [0.32, 0.68, 0.94]) {
      const stripe = new T.Mesh(
        new T.TorusGeometry(hillRadius * ratio, 0.042, 8, 48),
        new T.MeshStandardMaterial({ color: 0xfff3ae }),
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.y = hillHeight * (1 - ratio);
      hill.add(stripe);
    }
    return { hill, side };
  });
  let keys = new Set(),
    taps = {};
  let audio, speak, perform;
  let music = true;
  try {
    music = localStorage.getItem("bumpo.music") !== "off";
  } catch {}
  function mood() {
    if (!music) return null;
    if (state === "play")
      return game.end - game.time <= game.finale ? "rush" : "play";
    return ["guide", "menu", "online", "connecting", "lobby"].includes(state)
      ? "menu"
      : null;
  }
  let readCues = cueReader();
  // Browsers only allow audio after a click or key press.
  function unlock() {
    if (!audio && window.AudioContext) {
      audio = new AudioContext();
      speak = speaker(audio);
      perform = band(audio);
    }
    audio?.resume();
  }
  function hear() {
    const cues = readCues(game);
    if (!volume || !speak) return;
    const self = game.players[game.me ?? 0];
    const turn = view === 2 ? 0 : yaw;
    for (const { name, at, own } of cues) {
      if (own || !at) {
        speak(name);
        continue;
      }
      const dx = at.x - self.x,
        dz = at.z - self.z;
      const side = dx * Math.cos(turn) - dz * Math.sin(turn);
      speak(
        name,
        0.8 / (1 + 0.16 * Math.hypot(dx, dz)),
        T.MathUtils.clamp(side / 9, -0.8, 0.8),
      );
    }
  }
  function clear() {
    keys.clear();
    taps = {};
    acc = 0;
  }
  const aim = () => cameraAim(view, yaw);
  function dialog(mode, title, html, buttons) {
    clear();
    state = mode;
    document.body.classList.toggle("lobby", ["menu", "guide"].includes(mode));
    document.body.classList.toggle("honours", honours.includes(mode));
    document.body.classList.remove("victory");

    modal.hidden = false;
    panel.innerHTML =
      "<small>SKY PUNCH CARNIVAL</small><h1>" + title + "</h1>" + html;
    primary = buttons[0]?.[1];
    for (let [name, action] of buttons) {
      const b = document.createElement("button");
      b.textContent = name;
      b.onclick = () => {
        unlock();
        action();
        b.blur();
      };
      panel.append(b);
    }
  }
  function play() {
    clear();
    modal.hidden = true;
    state = "play";
    document.body.classList.remove("lobby");

    unlock();
  }
  function newGame() {
    pitch = yaw = 0;
    // A new seed moves the traps, hills and props.
    const seed = 1 + Math.floor(Math.random() * 9999);
    game = new Match(ai, bots, seed, chosen);
    play();
  }
  let socket, room, heartbeat, sendTimer;
  const glide = glider();
  let heard = 0,
    tries = 0,
    quitAt = 0;
  // The host is whoever still plays and joined first.
  const hosting = () => game.players.find((p) => !p.bot)?.id === room?.id;
  const inMatch = () =>
    !!room && ["countdown", "play", "victory", "onlineResult"].includes(state);
  function leave() {
    clearInterval(heartbeat);
    clearInterval(sendTimer);
    const old = socket;
    socket = null;
    room = null;
    tries = quitAt = 0;
    old?.close();
    game = new Match(ai);
    menu();
  }
  function fail(reason) {
    leave();
    dialog("error", t.room.title, "<p></p>", [[t.returnTo, menu]]);
    panel.querySelector("p").textContent = reason;
  }
  function online() {
    if (location.hostname === "127.0.0.1" && location.port === "8124") {
      location.href = "http://127.0.0.1:8136/";
      return;
    }
    dialog(
      "online",
      t.online,
      `<p>${t.room.intro(cast.length)}</p><input id="invite" aria-label="${t.room.code}" maxlength="7" placeholder="${t.room.placeholder}" autocomplete="off"><br>`,
      [
        [t.room.create, () => connect("create")],
        [t.room.join, join],
        [t.returnTo, menu],
      ],
    );
    const field = $("#invite");
    field.onkeydown = (e) => {
      e.stopPropagation();
      if (e.code === "Enter") join();
      if (e.code === "Escape") menu();
    };
    function join() {
      const code = $("#invite").value.trim().toUpperCase();
      if (/^[A-Z2-9]{7}$/.test(code)) connect(code);
      else panel.querySelector("p").textContent = t.room.badCode;
    }
  }
  function connect(code) {
    if (!window.matchServer && !/^https?:$/.test(location.protocol))
      return fail(t.room.noServer);
    dialog("connecting", t.online, `<p>${t.room.connecting}</p>`, [
      [t.cancel, leave],
    ]);
    dial(code, code + ":" + chosen);
  }
  // A short break in the connection must not cost anyone the match.
  function resume(ws) {
    if (socket !== ws) return;
    clearInterval(heartbeat);
    ws.onclose = ws.onmessage = null;
    ws.close();
    if (!inMatch() || ++tries > 10) return fail(t.room.lost);
    setTimeout(
      () => {
        if (socket === ws)
          dial(room.code, `${room.code}:${chosen}:${room.key}`);
      },
      Math.min(2000, 250 * tries),
    );
  }
  function dial(code, first) {
    // The public page plays on a separate match server.
    const home = location.origin.replace(/^http/, "ws") + "/ws";
    const ws = new WebSocket((window.matchServer ?? home) + "?room=" + code);
    socket = ws;
    heard = performance.now();
    clearInterval(heartbeat);
    let sent = heard;
    heartbeat = setInterval(() => {
      const now = performance.now();
      if (ws.readyState === 1 && now - sent > 9000) {
        ws.send("ping");
        sent = now;
      }
      // A dead network does not always close the socket.
      const quiet = now - heard;
      if (
        quiet > (state === "play" ? 3000 : 8000) &&
        (state === "play" || ws.readyState !== 1)
      )
        resume(ws);
    }, 1000);
    ws.onopen = () => ws.send(first);
    ws.onclose = () => resume(ws);
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return;
      const msg = JSON.parse(data);
      heard = performance.now();
      if (msg.error)
        return fail(
          tries ? t.room.lost : (t.errors[msg.error] ?? t.errors.other),
        );
      if (msg.code) {
        clearInterval(sendTimer);
        const interrupted = !!room && msg.count < room.count;
        room = msg;
        const buttons = [];
        if (!room.id && room.count >= 2)
          buttons.push([t.room.start, () => ws.send("start")]);
        buttons.push([t.leave, leave]);
        dialog(
          "lobby",
          room.code,
          `<p>${t.room.share}</p><h2>` +
            room.skins
              .map(
                (_, i) => character(i).name + (i === room.id ? t.room.you : ""),
              )
              .join(", ") +
            "<br>" +
            room.count +
            " / " +
            cast.length +
            ` ${t.room.players}</h2><p>` +
            (room.skins[room.id] === chosen
              ? ""
              : t.room.taken(cast[chosen].name)) +
            (interrupted ? t.room.left : "") +
            (room.count < 2
              ? t.room.waiting
              : room.id
                ? t.room.waitHost
                : t.room.ready) +
            "</p>",
          buttons,
        );
        primary = () => {
          if (!room.id && room.count >= 2) ws.send("start");
        };
        return;
      }
      if (msg.countdown !== undefined) {
        clearInterval(sendTimer);
        game = new Match(null);
        game.me = room.id;
        dialog(
          "countdown",
          msg.countdown || t.room.go,
          `<p>${t.room.playing(character(room.id).name)}</p>`,
          [],
        );
        return;
      }
      if (!msg.rows || !room) return;
      tries = 0;
      // After the end a snapshot only tells who left or came back.
      if (["victory", "onlineResult"].includes(state) && game.done) {
        game.accept(msg);
        if (state === "onlineResult") cheer.scores();
        return;
      }
      if (state !== "play") {
        game = new Match(null);
        game.me = room.id;
        play();
        quitAt = 0;
        clearInterval(sendTimer);
        sendTimer = setInterval(() => {
          if (socket?.readyState === 1 && socket.bufferedAmount < 2048)
            socket.send(JSON.stringify(input()));
        }, 1000 / 30);
      }
      game.accept(msg);
      glide.push(game.time, game.history[0]);
      hear();
      if (game.done) {
        clearInterval(sendTimer);
        celebrate(() => {
          const sorted = rank();
          const title =
            sorted[0].score === sorted[1].score
              ? t.tie
              : sorted[0].id === room.id
                ? t.won
                : t.wins(sorted[0].label);
          const host = hosting();
          const buttons = host ? [[t.rematch, () => socket.send("start")]] : [];
          buttons.push([t.leave, leave]);
          dialog(
            "onlineResult",
            title,
            sorted
              .map(
                (p) =>
                  "<div class=row>" +
                  nameOf(p) +
                  "<b>" +
                  seconds(p) +
                  "</b></div>",
              )
              .join("") + (host ? "" : `<p>${t.room.waitRematch}</p>`),
            buttons,
          );
        });
      }
    };
  }

  function choose(i) {
    chosen = i;
    try {
      localStorage.setItem("bumpo.cast", cast[i].name);
    } catch {}
  }
  const goHome = () =>
    (location.href = window.homePage + (lang === "id" ? "id.html" : ""));
  // Without a keyboard nobody can move, so say so before the menu.
  function needsKeys() {
    dialog("guide", t.keyboard.title, `<p>${t.keyboard.text}</p>`, [
      ...(window.homePage ? [[t.home, goHome]] : []),
      [t.keyboard.anyway, menu],
    ]);
  }
  function guide() {
    game = new Match(ai);
    dialog("guide", t.guide, t.steps, [[t.toMenu, menu]]);
  }
  function menu() {
    game = new Match(ai);
    dialog(
      "menu",
      "BUMPO!",
      `<div class="cast" role="group" aria-label="${t.character}">${cast.map((c, i) => `<button type="button" aria-pressed="${chosen === i}" style="--swatch:${hex(c)}">${c.name}</button>`).join("")}</div>
      <div class="setup"><label>${t.opponents} <select id="bots">${cast
        .slice(1)
        .map((_, i) => i + 1)
        .map(
          (n) =>
            '<option value="' +
            n +
            '" ' +
            (n === bots ? "selected" : "") +
            ">" +
            t.bots(n) +
            "</option>",
        )
        .join("")}</select></label>
      <label>${t.camera} <select id="view">${t.views.map((v, i) => '<option value="' + i + '" ' + (view === i ? "selected" : "") + ">" + v + "</option>").join("")}</select></label>
      <label>${t.language} <select id="lang">${Object.entries(languages)
        .map(
          ([key, name]) =>
            `<option value="${key}" ${key === lang ? "selected" : ""}>${name}</option>`,
        )
        .join("")}</select></label></div>`,
      [
        [t.solo, newGame],
        // The public site has no match server yet.
        ...(window.soloOnly ? [] : [[t.online, online]]),
        [t.guide, guide],
        [
          t.sound(volume),
          () => {
            volume = !volume;
            menu();
          },
        ],
        [
          t.music(music),
          () => {
            music = !music;
            try {
              localStorage.setItem("bumpo.music", music ? "on" : "off");
            } catch {}
            menu();
          },
        ],
        ...(window.homePage ? [[t.home, goHome]] : []),
      ],
    );
    panel.querySelectorAll(".cast button").forEach(
      (button, i) =>
        (button.onclick = () => {
          choose(i);
          panel
            .querySelectorAll(".cast button")
            .forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
          button.blur();
        }),
    );
    $("#bots").onchange = (e) => (bots = Number(e.target.value));
    $("#view").onchange = (e) => (view = Number(e.target.value));
    $("#lang").onchange = (e) => {
      speakIn(e.target.value);
      remember(lang);
      menu();
      $("#lang").focus();
    };
  }
  function pause() {
    dialog("pause", t.paused, `<div class="keys">${keymap(t.controls)}</div>`, [
      [t.resume, play],
      [
        t.restart,
        () => {
          newGame();
        },
      ],
      [t.menu, menu],
    ]);
  }
  const rank = () => game.players.slice().sort((a, b) => b.score - a.score);
  const seconds = (p) => (p.score / 60).toFixed(2); // Points: one a second, two in the finale.
  // The winner celebrates first. Any key, a click or the clock brings the scores.
  let cheer = null;
  const honours = ["victory", "result", "onlineResult"];
  function celebrate(scores) {
    clear();
    const sorted = rank();
    const tied = sorted.filter((p) => p.score === sorted[0].score).length;
    cheer = { ranks: sorted.map((p) => p.id), tied, from: glowTime, scores };
    state = "victory";
    modal.hidden = true;
    document.body.classList.add("victory");
    const [champ] = sorted;
    const own = tied === 1 && champ.id === (game.me ?? 0);
    $("#champion").textContent =
      tied > 1 ? t.tie : own ? t.won : t.wins(character(champ.id).name);
    $("#champion").style.color = tied > 1 ? "#ffda49" : css(champ.id);
  }
  function showScores() {
    if (state === "victory") cheer.scores();
  }
  function finished() {
    const sorted = rank(),
      champ = sorted[0],
      tie = sorted[1]?.score === champ.score;
    const rows = sorted
      .map(
        (p) =>
          '<div class=row style="color:' +
          css(p.id) +
          '">' +
          nameOf(p) +
          "<span>" +
          seconds(p) +
          "</span></div>",
      )
      .join("");
    const top = (k) => sorted.slice().sort((a, b) => b[k] - a[k])[0];
    const awards = Object.entries(t.awards)
      .map(([k, award]) =>
        top(k)[k]
          ? award + " · " + nameOf(top(k)) + " (" + top(k)[k] + ")"
          : "",
      )
      .filter(Boolean)
      .join("<br>");
    dialog(
      "result",
      tie ? t.tie : champ.bot ? t.wins(champ.label) : t.won,
      rows + "<p>" + awards + "</p>",
      [
        [t.rematch, newGame],
        [t.replay, replay],
        [t.menu, menu],
      ],
    );
  }
  function replay() {
    clear();
    state = "replay";
    modal.hidden = true;
    historyIndex = Math.min(game.end - 300, Math.max(0, game.highlight - 150));
  }
  function press(k) {
    if (state === "victory") {
      if (["Enter", "Space", "Escape"].includes(k)) showScores();
      return;
    }
    if (k === "Escape" && socket) {
      // One slip of the finger should not end an online match.
      const sure = state !== "play" || performance.now() - quitAt < 3000;
      quitAt = performance.now();
      if (sure) leave();
      return;
    }
    if (k === "Escape") {
      if (state === "play") pause();
      else if (state === "pause") play();
      else if (state === "replay") finished();
      else menu();
      return;
    }
    if (state !== "play") {
      if (k === "Enter" && !modal.hidden) primary?.();
      return;
    }
    if (k === "KeyH") {
      help = !help;
      return;
    }
    if (k === "KeyV") {
      view = (view + 1) % 3;

      return;
    }
    keys.add(k);
    if (k === "Space") taps.jump = true;
    if (k === "KeyJ") {
      taps.slap = true;
      taps.aim = aim();
    }
    if (k === "KeyQ") taps.use = true;
    if (k === "KeyF" || k === "ControlLeft") taps.dive = true;
    if (k === "KeyE" || k === "KeyK") taps.grab = true;
  }
  function up(k) {
    keys.delete(k);
    if (k === "KeyK" || k === "KeyE") {
      taps.release = true;
      taps.aim = aim();
    }
  }
  onkeydown = (e) => {
    if (e.target.tagName === "SELECT") return;
    if (e.repeat || e.metaKey || e.altKey) return;
    if (state === "play" && e.code.startsWith("Arrow")) e.preventDefault();
    if (e.code === "Space" || e.code === "Enter") e.preventDefault();
    press(e.code);
  };
  onkeyup = (e) => up(e.code);
  oncontextmenu = (e) => e.preventDefault();
  function turn(sideways, down) {
    yaw -= sideways;
    pitch = T.MathUtils.clamp(pitch + down, -0.32, 0.56);
  }
  let dragging = false;
  function drag(on) {
    dragging = on;
    document.body.style.cursor = on ? "grabbing" : "";
  }
  onmousedown = (e) => {
    if (state === "victory") return showScores();
    if (state !== "play") return;
    if (e.button === 0) press("KeyJ");
    if (e.button === 2 && view !== 2) drag(true);
  };
  onmouseup = (e) => {
    if (e.button === 0) up("KeyJ");
    if (e.button === 2) drag(false);
  };
  // While a button is held the browser keeps sending moves from outside the window.
  onmousemove = (e) => {
    if (!dragging) return;
    if (!(e.buttons & 2) || state !== "play" || view === 2) return drag(false);
    turn(e.movementX * 0.0055, e.movementY * 0.003);
  };
  onblur = () => {
    drag(false);
    if (socket) {
      clear();
      return;
    }
    if (state === "play") pause();
  };
  function input() {
    const down = (k) => +keys.has(k);
    const x = down("KeyD") - down("KeyA"),
      z = down("KeyS") - down("KeyW");
    const angle = view === 2 ? 0 : yaw;
    const result = {
      x: Math.round(80 * (x * Math.cos(angle) + z * Math.sin(angle))),
      z: Math.round(80 * (z * Math.cos(angle) - x * Math.sin(angle))),
      aim: aim(),
      run: !!down("ShiftLeft"),
      grab: keys.has("KeyE") || keys.has("KeyK"),
      ...taps,
    };
    taps = {};
    return result;
  }
  const sparks = group();
  const rays = Array.from({ length: 10 }, (_, i) =>
    box(0, 0, 0, 0.085, 0.085, 0.45, i % 2 ? 0xffeb45 : 0xffffff, 0.03, sparks),
  );
  const home = overview.position.clone();
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  function draw(delta) {
    if (!game.players) return;
    const podium = honours.includes(state) && cheer;
    const posing = podium || ["guide", "menu"].includes(state);
    if (posing) menuTime += delta * 60;
    const tags = [];
    const replaying = state === "replay";
    const frame = replaying ? game.history[Math.floor(historyIndex)] : null;
    const smooth = socket && state === "play" ? glide.at(delta) : null;
    const time = frame
      ? Math.floor(historyIndex) + 1
      : (smooth?.time ?? game.time);
    const scenery = frame ?? smooth ?? game;
    const cheering = podium ? glowTime - cheer.from : 0;
    if (state === "victory" && cheering > CHEER) showScores();
    const stage = podium ? podiumRows(cheer.ranks, cheer.tied, cheering) : null;
    const at = (i) => (frame ?? stage ?? smooth)?.[i];
    const n = game.players.length;
    // Who wears the crown on stage. Nobody after a tie.
    const star = podium
      ? cheer.tied > 1
        ? undefined
        : cheer.ranks[0]
      : chosen;
    const pos = (obj, p, i) => {
      const [x, y, z, out] = at(i) || [p.x, p.y, p.z, p.out];
      obj.visible = !out;
      obj.position.set(x, y, z);
    };
    const me = game.me ?? 0,
      self = { ...game.players[me] };
    if (smooth) [self.x, self.y, self.z] = smooth[me];
    const mode =
      (state === "play" || state === "pause") && !self.out ? view : 2;
    $("#aim").hidden = mode !== 1;
    cam = mode === 2 ? overview : follow;
    if (mode === 2) overview.position.copy(home);
    else {
      if (state === "play") {
        const held = (...codes) => Number(codes.some((code) => keys.has(code)));
        turn(
          (held("ArrowRight") - held("ArrowLeft")) * delta * 2.35,
          (held("ArrowDown") - held("ArrowUp")) * delta * 0.85,
        );
        if (mode === 0)
          zoom = T.MathUtils.clamp(
            zoom +
              (held("Minus", "NumpadSubtract") - held("Equal", "NumpadAdd")) *
                delta *
                5,
            3,
            10,
          );
      }
      const lifting = game.history.at(-1)?.[me]?.[11] === "lift";
      liftBlend += (Number(lifting) - liftBlend) * Math.min(1, delta * 6);
      const distance = zoom + 2 * liftBlend;
      positionCamera(follow, mode, yaw, pitch, distance, self, liftBlend);
    }
    if (podium) {
      cam = follow;
      panelShift +=
        (Number(state !== "victory") - panelShift) * Math.min(1, delta * 4);
      const last = cheer.ranks.length - 1;
      const sulking = last >= cheer.tied && actors[cheer.ranks[last]];
      ceremony.show(follow, cheering, panelShift, sulking && sulking.model);
    } else if (posing) {
      cam = follow;
      follow.position.set(-0.55, 1.85, 6.75);
      follow.lookAt(
        innerWidth > 650 ? (-innerWidth / innerHeight) * 1.23 : 0,
        // The panel sits below on a narrow window, so raise the character.
        innerWidth > 650 ? 0.9 : -0.35,
        3,
      );
    }
    if (!podium) {
      ceremony.hide();
      panelShift = 0;
    }
    // Clear the floor for the podium.
    for (const o of [fan, pad, arm, ...hills.map((h) => h.hill)])
      o.visible = !podium;
    cam.updateMatrixWorld();
    const offstage = { x: 0, z: -60 };
    drawSky(scenery, podium ? offstage : game.button, time, delta);
    drawTraps(scenery, time, !!podium);
    const [hillX, hillZ] = game.hill;
    for (const { hill, side } of hills)
      hill.position.set(side * hillX, 0, hillZ);
    glowTime += delta;
    deck.scale.z = 1.5;
    deck.scale.x = scenery.radius / 6;
    for (const [o, p] of [
      [fan, game.fan],
      [pad, game.pad],
      [arm, game.pivot],
    ])
      o.position.set(p.x, 0, p.z);
    arm.rotation.y = -scenery.angle;
    rotor.rotation.y = time * 0.21;
    rotor.visible = true;
    rotor.scale.setScalar(scenery.wind ? 1 : 0.68);
    if (!scenery.wind) rotor.rotation.y = 0;
    items.forEach((o, i) => {
      pos(o, game.items[i], n + i);
      if (podium) o.visible = false;
      o.rotation.z = o.position.y > 0.1 ? time * 0.12 : 0;
    });
    pos(crown, game.crown, n + 1);
    crown.rotation.set(0, time * 0.055, 0);
    const owner = frame ? frame[n + 1][10] : game.crown.owner?.id;
    if (!stage && (owner == null || owner < 0))
      crown.position.y += 0.16 + 0.06 * Math.sin(time * 0.09);
    actors.forEach((a, i) => {
      const p = game.players[i],
        { root, tag, ring } = a;
      if (!p) {
        root.visible = ring.visible = false;
        tag.hidden = true;
        return;
      }
      pos(root, p, i);
      const data = at(i) ||
        game.history.at(-1)?.[i] || [p.x, p.y, p.z, 0, p.dx, p.dz, 0, 0, 0, 0];
      const own = mode === 1 && i === me;
      a.arms(own);
      // Knocked down or carried, the arms would tumble across the camera.
      if (own && (data[6] || data[13])) root.visible = false;
      // Nothing to stand on while dropping through a trapdoor.
      ring.visible = root.visible && !own && !podium && data[1] > -0.05;
      tag.hidden = !root.visible || own;
      tag.classList.toggle("holder", owner === i);
      if (!root.visible) return;
      const [x, y, z, , dx, dz, stun, pose, vx, vz] = data;
      const floor = data.base ?? ground(x, z);
      ring.position.set(x, floor + 0.056, z);
      a.contact.material.opacity = 0.83 / (1 + Math.max(0, y - floor));
      const slope = floor > 0 ? hillHeight / hillRadius : 0;
      const azimuth = Math.atan2(z - hillZ, x - Math.sign(x) * hillX);
      ring.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        new T.Vector3(
          slope * Math.cos(azimuth),
          1,
          slope * Math.sin(azimuth),
        ).normalize(),
      );
      root.rotation.set(
        stun && !data[13] ? -0.8 : 0,
        posing && !stage ? -0.38 : Math.atan2(dx, dz),
        // The victim shakes harder with every kick.
        data[10] >= 0 ? 0.07 * (data[23] ?? 0) * Math.sin(time * 1.7) : 0,
        "YXZ",
      );
      const clock = posing ? menuTime : time;
      a.dress(cast.indexOf(character(i)));
      a.halo.material.color.set(character(i).hat);
      tag.style.color = css(i);
      a.motion(data, clock, i);
      a.rig.animate(data);
      const crowned = podium ? i === star : owner === i;
      a.rig.expression(data.face ?? data, clock, i, crowned);
      if (own) return;
      const point = new T.Vector3(x, y + (i === owner ? 2.5 : 2.05), z).project(
        cam,
      );
      const off =
        mode !== 2 &&
        (point.z > 1 ||
          point.z < 0 ||
          Math.abs(point.x) > 0.89 ||
          Math.abs(point.y) > 0.92);
      if (off) {
        const side =
          (x - self.x) * Math.cos(yaw) - (z - self.z) * Math.sin(yaw);
        tag.style.left =
          side < 0 ? "max(52px, 6%)" : "min(calc(100% - 52px), 94%)";
        tag.style.top = 38 + i * 5 + "%";
        tag.textContent =
          (owner === i ? "♛ " : "") +
          (side < 0 ? "◀ " : "▶ ") +
          character(i).name;
        return;
      }
      tag.style.left = (1 + point.x) * 50 + "%";
      let top = ((1 - point.y) * innerHeight) / 2;
      const left = ((1 + point.x) * innerWidth) / 2;
      while (
        tags.some(
          ([x, y]) => Math.abs(x - left) < 105 && Math.abs(top - y) < 24,
        )
      )
        top -= 24;
      tags.push([left, top]);
      tag.style.top = top + "px";
      tag.textContent =
        (owner === i ? "♛ " : "") +
        nameOf(p) +
        (stun ? " ✹" : !frame && Math.max(...p.anger) > 0.6 ? " 😡" : "");
    });
    if (podium && star === undefined) crown.visible = false;
    drawPowers(
      scenery,
      actors.map((actor, i) =>
        actor.root.visible && !(mode === 1 && i === me)
          ? (at(i) ?? game.history.at(-1)?.[i])
          : null,
      ),
      time,
      !!podium,
    );
    const wearer = actors[stage ? star : owner];
    if (wearer?.root.visible) {
      // Rest on the helmet dome and follow every wobble.
      const helmet = wearer.model.getObjectByName("Helmet");
      helmet.updateWorldMatrix(true, false);
      helmet.getWorldQuaternion(crown.quaternion);
      helmet.getWorldPosition(crown.position);
      crown.position.add(
        new T.Vector3(0, 0.31, 0).applyQuaternion(crown.quaternion),
      );
    }
    shine(crown, ground(crown.position.x, crown.position.z), {
      shown: crown.visible,
      own: mode === 1 && owner === me,
      clock: glowTime,
      eye: cam.position,
    });
    $("#round").innerHTML = replaying
      ? "REPLAY ×0.5"
      : "<kbd>V</kbd>" + t.views[view];
    $("#clock").textContent = Math.ceil((game.end - time) / 60) + "s";
    const finale = game.end - time < game.finale && time < game.end;
    $("#clock").classList.toggle("double", finale);
    if (!frame && $("#scores").dataset.tick !== String(time)) {
      $("#scores").dataset.tick = time;
      $("#scores").innerHTML = rank()
        .map(
          (p) =>
            `<div style="color:${css(p.id)}"${p.id === me ? ' class="me"' : ""}><span>${owner === p.id ? "♛ " : ""}${nameOf(p)}</span><span>${(p.score / 60).toFixed(1)}</span></div>`,
        )
        .join("");
    }
    $("#scores").hidden = !!frame;
    $("#scores").style.display = frame ? "none" : "grid";
    // Speak up only when something happens, so the arena stays readable.
    const event = game.events.at(-1);
    let feed = "";
    if (frame) feed = t.news.back;
    else if (socket && performance.now() - quitAt < 3000 && quitAt)
      feed = t.news.quit;
    else if (tries && state === "play") feed = t.news.lost;
    else if (self.out) feed = t.news.out(Math.ceil(self.out / 60));
    else if (game.history.at(-1)?.[me]?.[10] >= 0) {
      const done = game.history.at(-1)[me][23];
      feed =
        t.news.kick +
        "●".repeat(done) +
        "○".repeat(Math.max(0, game.kicks - done));
    } else if (game.roller?.warning) feed = t.news.ball;
    else if (game.punch > 255) feed = t.news.punch;
    else if (finale && game.end - time > game.finale - 110)
      feed = t.news.double;
    else if (event && time - event[0] < 90) feed = news(event);
    else if (time < 180) feed = t.news.start;
    else if (time < 420) feed = t.news.gift;
    else if (time > 600 && time < 840 && !game.punch) feed = t.news.button;
    // Writing the same words again would make a screen reader repeat them.
    if ($("#feed").textContent !== feed) $("#feed").textContent = feed;
    $("#feed").hidden = !feed;
    $("#hint").classList.toggle("faded", !!frame || time > 600);
    $("#help").hidden = !help || state !== "play";
    const [carry, rush] = (game.history.at(-1)?.[me] ?? []).slice(24, 26);
    const carried = t.powers[carry ?? 0];
    $("#power").hidden = state !== "play" || !(carried || rush);
    $("#power").innerHTML = carried
      ? `<kbd>Q</kbd><b>${carried[0]}</b>${carried[1]}`
      : `<b>${t.powers[3][0]}</b>${((rush ?? 0) / 60).toFixed(1)}`;
    const impact = frame ? frame.impact : game.impact;
    const age = impact ? time - impact.time : 100;
    sparks.visible = age >= 0 && age < 13;

    if (sparks.visible) {
      const t = age / 13;
      sparks.position.set(impact.x, impact.y, impact.z);
      rays.forEach((r, i) => {
        const angle = (i * Math.PI) / 5;
        r.position
          .set(Math.cos(angle), Math.sin(angle), -Math.sin(angle) * 0.6)
          .multiplyScalar(0.32 + t * 0.8);
        r.rotation.set(0, Math.PI / 2, 0);
        r.rotation.order = "ZXY";
        r.rotation.z = angle;
        r.scale.setScalar(1 - t);
      });
      if (!calm.matches)
        cam.position.x +=
          Math.cos(age * 2) * 0.008 * impact.power * (1 - t) ** 2;
    }
    if (mode === 1 && owner === me) crown.visible = false;
    renderer.render(scene, cam);
  }
  let prev = performance.now();
  function loop(now) {
    const delta = Math.min(0.2, (now - prev) / 1000);
    prev = now;
    if (state === "play" && !socket) {
      acc += delta * 60;
      while (acc >= 1 && state === "play") {
        game.tick(input());
        acc--;
        hear();
        if (game.impact?.time === game.time) {
          if (game.players[0].stun === 26 || game.players[0].pose === 13)
            acc = Math.min(acc, -2);
        }
        if (game.done) celebrate(finished);
      }
    } else if (state === "replay") {
      historyIndex += delta * 30;
      if (
        historyIndex >= Math.min(game.end, Math.max(300, game.highlight + 150))
      )
        finished();
    }
    draw(delta);
    perform?.(mood());
    requestAnimationFrame(loop);
  }
  if (matchMedia("(hover: none) and (pointer: coarse)").matches) needsKeys();
  else menu();
  requestAnimationFrame(loop);
}
boot();
